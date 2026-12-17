(() => {
    const API_BASE = "http://localhost:3000";
    const TOKEN_KEY = "salonManager.token.v1";
    const agenda = document.querySelector(".agenda");

    if (!agenda) return;

    const agendaMessage = document.getElementById("agenda-mensagem");
    const agendaLoading = document.getElementById("agenda-carregando");
    const agendaEmpty = document.getElementById("agenda-vazia");
    const selectedDateInput = document.getElementById("data-selecionada");
    const dateLabel = document.getElementById("data");
    const overlayCreate = document.getElementById("overlay-add-cliente");
    const createForm = document.querySelector(".form-agendamento");
    const createError = document.getElementById("erro-agendamento");
    const createClient = document.getElementById("cliente-agendamento");
    const createProcedures = document.getElementById("lista-procedimentos");
    const createAddProcedure = document.getElementById("adicionar-procedimento");
    createAddProcedure.addEventListener("click", event => {
        event.preventDefault();
        addCreateProcedure().catch(error => tratarErro(
            createError,
            error,
            "Não foi possível adicionar o procedimento."
        ));
    });
    const createTotal = document.getElementById("valor-agendamento");
    const createSignalEnabled = document.getElementById("configurar-sinal");
    const createSignalField = document.getElementById("campo-percentual-sinal");
    const createSignalPercent = document.getElementById("percentual-sinal");
    const createSignalValue = document.getElementById("valor-sinal");
    const createDate = document.getElementById("data-agendamento");
    const createStartTime = document.getElementById("horario-agendamento");
    const createEndTime = document.getElementById("horario-fim-agendamento");
    const overlayDetails = document.getElementById("overlay-edt-agendamento");
    const detailsForm = document.querySelector(".edt-form-agendamento");
    const detailsSection = document.getElementById("detalhes-atendimento");
    const detailsMessage = document.getElementById("edt-mensagem");
    const editFields = document.querySelector(".edt-campos");
    const editClient = document.getElementById("edt-cliente");
    const editProcedures = document.getElementById("edt-lista-procedimentos");
    const editAddProcedure = document.getElementById("edt-adicionar-procedimento");
    const editTotal = document.getElementById("edt-valor");
    const editSignalEnabled = document.getElementById("edt-configurar-sinal");
    const editSignalField = document.getElementById("edt-campo-percentual-sinal");
    const editSignalPercent = document.getElementById("edt-percentual-sinal");
    const editSignalValue = document.getElementById("edt-valor-sinal");
    const editDate = document.getElementById("edt-data");
    const editStartTime = document.getElementById("edt-horario");
    const editEndTime = document.getElementById("edt-horario-fim");
    const editObservations = document.getElementById("edt-observacoes");
    const editTitle = document.getElementById("titulo-edt-agendamento");
    const editButton = document.getElementById("btn-editar-agendamento");
    const saveEditButton = document.getElementById("btn-salvar-edicao");
    const closeDetailsButton = document.getElementById("btn-fechar-detalhes");
    const deleteButton = document.getElementById("btn-excluir-atendimento");
    const cancelAppointmentButton = document.getElementById("btn-cancelar-atendimento");
    const openPaymentButton = document.getElementById("btn-abrir-recebimento");
    const paymentOverlay = document.getElementById("overlay-cobranca");
    const paymentForm = document.getElementById("form-recebimento");
    const paymentError = document.getElementById("erroPagamento");
    const paymentType = document.getElementById("tipoRecebimento");
    const paymentMethod = document.getElementById("formaPagamento");
    const paymentAmount = document.getElementById("valorPagamento");
    const paymentSummaryClient = document.getElementById("resumo-cliente");
    const paymentSummaryProcedures = document.getElementById("resumo-procedimentos");
    const paymentSummaryCount = document.getElementById("quantidade-procedimentos");
    const paymentSummaryBalance = document.getElementById("resumo-valor");
    const paymentHistory = document.getElementById("lista-historico-recebimentos");
    const paymentHistoryCount = document.getElementById("quantidade-recebimentos");

    const state = {
        appointments: [],
        clients: [],
        professionals: [],
        procedures: [],
        catalogErrors: [],
        catalogsReady: false,
        selectedDate: localDate(),
        currentDetail: null,
        editing: false
    };

    let catalogPromise = null;
    let procedureFieldId = 0;
    const autocompleteControllers = new WeakMap();

    class ErroExibivel extends Error {
        constructor(message, payload = null) {
            super(message);
            this.name = "ErroExibivel";
            this.payload = payload;
        }
    }

    function localDate(date = new Date()) {
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function formatCurrency(cents) {
        return (cents / 100).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        });
    }

    function moneyToCents(value) {
        const cleaned = String(value).trim().replace(/[^\d,.-]/g, "");
        if (!cleaned) return null;

        const normalized = cleaned.includes(",")
            ? cleaned.replace(/\./g, "").replace(",", ".")
            : cleaned;
        const amount = Number(normalized);

        if (!Number.isFinite(amount) || amount < 0) return null;

        const cents = Math.round(amount * 100);
        return Math.abs(amount * 100 - cents) < 0.00001 ? cents : null;
    }

    function dateForDisplay(value) {
        if (!value) return "Não informado";
        const [year, month, day] = value.slice(0, 10).split("-").map(Number);
        if (!year || !month || !day) return value;
        return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
    }

    function dateTimeForDisplay(value) {
        if (!value) return "Não informado";
        const [date, time] = value.split(" ");
        return `${dateForDisplay(date)}${time ? ` às ${time.slice(0, 5)}` : ""}`;
    }

    function statusForDisplay(status) {
        return {
            nao_iniciado: "Não iniciado",
            em_andamento: "Em andamento",
            concluido: "Concluído",
            cancelado: "Cancelado",
            pendente: "Pendente",
            parcial: "Parcial",
            quitado: "Quitado",
            encerrado: "Encerrado",
            devolucao_pendente: "Devolução pendente",
            realizada: "Realizada"
        }[status] || status || "Não informado";
    }

    function statusClass(status) {
        return {
            nao_iniciado: "nao-iniciado",
            em_andamento: "em-andamento",
            concluido: "concluido",
            cancelado: "cancelado"
        }[status] || "";
    }

    function paymentMethodForDisplay(method) {
        return {
            pix: "Pix",
            dinheiro: "Dinheiro",
            cartao_credito: "Cartão (crédito)",
            cartao_debito: "Cartão (débito)"
        }[method] || method || "Não informado";
    }

    function showMessage(element, message, type = "error") {
        element.textContent = message || "";
        element.hidden = !message;
        element.classList.toggle("mensagem-sucesso", type === "success");
        element.classList.toggle("mensagem-aviso", type === "warning");
    }

    function tratarErro(element, error, fallbackMessage, prefix = "", type = "error") {
        if (error instanceof ErroExibivel) {
            showMessage(element, `${prefix}${error.message}`, type);
            return;
        }

        console.error(error);
        showMessage(element, fallbackMessage, type);
    }

    function redirectToLogin() {
        localStorage.removeItem(TOKEN_KEY);
        window.location.href = "../index.html";
    }

    async function apiRequest(path, options = {}) {
        const token = localStorage.getItem(TOKEN_KEY);
        if (!token) {
            redirectToLogin();
            throw new ErroExibivel("Sua sessão expirou. Entre novamente.");
        }

        const headers = { Authorization: `Bearer ${token}` };
        if (options.body !== undefined) headers["Content-Type"] = "application/json";

        const requestBody = options.body === undefined
            ? undefined
            : JSON.stringify(options.body);

        let response;
        try {
            response = await fetch(`${API_BASE}${path}`, {
                method: options.method || "GET",
                headers,
                body: requestBody
            });
        } catch {
            throw new ErroExibivel("Não foi possível conectar ao servidor.");
        }

        if (response.status === 401) {
            redirectToLogin();
            throw new ErroExibivel("Sua sessão expirou. Entre novamente.");
        }

        const responseText = await response.text();
        let data = null;
        if (responseText) {
            try {
                data = JSON.parse(responseText);
            } catch {
                throw new ErroExibivel("O servidor retornou uma resposta inválida.");
            }
        }

        if (!response.ok) {
            const mensagemBackend = typeof data?.mensagem === "string"
                ? data.mensagem.trim()
                : "";
            throw new ErroExibivel(mensagemBackend || "Não foi possível concluir a operação.", data);
        }

        return data;
    }

    async function carregarCatalogos() {
        if (state.catalogsReady) return true;
        if (catalogPromise) return catalogPromise;

        catalogPromise = (async () => {
            const resources = [
                ["clients", "clientes", "/clientes"],
                ["professionals", "profissionais", "/profissionais"],
                ["procedures", "procedimentos", "/procedimentos"]
            ];
            const results = await Promise.all(resources.map(async ([key, label, path]) => {
                try {
                    const data = await apiRequest(path);
                    if (!Array.isArray(data)) {
                        throw new Error(`Resposta inválida ao carregar ${label}.`);
                    }
                    state[key] = data;
                    return null;
                } catch (error) {
                    return error;
                }
            }));

            state.catalogErrors = results.filter(Boolean);
            state.catalogsReady = state.catalogErrors.length === 0;
            editAddProcedure.disabled = !state.procedures.length || !state.professionals.length;
            return state.catalogsReady;
        })();

        try {
            return await catalogPromise;
        } finally {
            catalogPromise = null;
        }
    }

    function showCatalogError(element) {
        if (state.catalogErrors.length) {
            tratarErro(
                element,
                state.catalogErrors[0],
                "Não foi possível carregar os dados necessários. Tente novamente."
            );
            return true;
        }

        const missing = [
            ["clients", "clientes"],
            ["professionals", "profissionais"]
        ].filter(([key]) => state[key].length === 0)
            .map(([, label]) => label);

        if (missing.length) {
            showMessage(
                element,
                `Não há ${missing.join(", ")} cadastrados para criar um agendamento.`
            );
            return true;
        }

        return false;
    }

    function updateDateLabel() {
        selectedDateInput.value = state.selectedDate;
        const [year, month, day] = state.selectedDate.split("-").map(Number);
        const label = new Date(year, month - 1, day).toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
        dateLabel.textContent = `${label.charAt(0).toLocaleUpperCase("pt-BR")}${label.slice(1)}`;
    }

    function makeElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function makeAppointmentRow(appointment) {
        const row = makeElement("div", "linha-agenda");
        const timeColumn = makeElement("div", "linha-hora");
        const start = String(appointment.horario_inicio || "").slice(0, 5);
        const end = String(appointment.horario_fim || "").slice(0, 5);
        timeColumn.appendChild(makeElement("p", "", `${start} - ${end}`));

        const card = makeElement("div", `linha-cliente ${statusClass(appointment.status)}`);
        card.dataset.id = appointment.id;

        const info = makeElement("div", "info-agendamento");
        info.appendChild(makeElement("p", "cliente", appointment.cliente));
        info.appendChild(makeElement(
            "p",
            "procedimento",
            (appointment.procedimentos || []).map(item => item.procedimento).join(" • ")
        ));

        const professionals = [...new Set(
            (appointment.procedimentos || []).map(item => item.profissional).filter(Boolean)
        )];
        const professional = makeElement("p", "profissional");
        const icon = makeElement("i", "ti ti-users");
        icon.setAttribute("aria-hidden", "true");
        professional.append(icon, document.createTextNode(professionals.join(" e ")));
        info.appendChild(professional);

        const actions = makeElement("div", "acoes-agendamento");
        const statusButton = makeElement("button", "btn-status");
        statusButton.type = "button";
        statusButton.dataset.action = "status";

        if (appointment.status === "nao_iniciado") {
            statusButton.textContent = "Iniciar atendimento";
        } else if (appointment.status === "em_andamento") {
            statusButton.textContent = "Concluir atendimento";
        } else {
            statusButton.textContent = statusForDisplay(appointment.status);
            statusButton.disabled = true;
        }

        const detailsButton = makeElement("button", "btn-editar");
        detailsButton.type = "button";
        detailsButton.title = "Ver detalhes";
        detailsButton.setAttribute("aria-label", `Ver detalhes de ${appointment.cliente}`);
        detailsButton.dataset.action = "details";
        const detailsIcon = makeElement("i", "ti ti-eye");
        detailsIcon.setAttribute("aria-hidden", "true");
        detailsButton.appendChild(detailsIcon);

        actions.append(statusButton, detailsButton);
        card.append(info, actions);
        row.append(timeColumn, card);
        return row;
    }

    function renderAgenda() {
        agenda.querySelectorAll(".linha-agenda").forEach(row => row.remove());
        const appointments = state.appointments.filter(
            appointment => appointment.data === state.selectedDate
        );

        appointments.forEach(appointment => agenda.appendChild(makeAppointmentRow(appointment)));
        agendaEmpty.hidden = appointments.length > 0;
    }

    async function carregarAgendamentos() {
        agenda.setAttribute("aria-busy", "true");
        agendaLoading.hidden = false;
        agendaEmpty.hidden = true;
        showMessage(agendaMessage, "");

        try {
            const data = await apiRequest("/agendamentos");
            if (!Array.isArray(data)) {
                throw new Error("Resposta inválida ao carregar os agendamentos.");
            }
            state.appointments = data;
            updateDateLabel();
            renderAgenda();
            return true;
        } catch (error) {
            state.appointments = [];
            agenda.querySelectorAll(".linha-agenda").forEach(row => row.remove());
            tratarErro(
                agendaMessage,
                error,
                "Não foi possível carregar os agendamentos. Tente novamente."
            );
            return false;
        } finally {
            agendaLoading.hidden = true;
            agenda.setAttribute("aria-busy", "false");
        }
    }

    function addSelectOptions(select, items, placeholder, selectedValue = "", extra = null) {
        select.replaceChildren();
        const firstOption = makeElement("option", "", placeholder);
        firstOption.value = "";
        select.appendChild(firstOption);

        const options = [...items];
        if (
            extra &&
            extra.id !== undefined &&
            !options.some(item => String(item.id) === String(extra.id))
        ) {
            options.push(extra);
        }

        options.forEach(item => {
            const option = makeElement("option", "", item.nome);
            option.value = item.id;
            select.appendChild(option);
        });
        select.value = selectedValue === null || selectedValue === undefined
            ? ""
            : String(selectedValue);
    }

    function setupAutocomplete(input, items, options = {}) {
        const existingController = autocompleteControllers.get(input);
        if (existingController) {
            existingController.setItems(items);
            existingController.setInitial(options.initial);
            return existingController;
        }

        input.dataset.selectedId = "";
        input.setAttribute("aria-autocomplete", "list");
        input.setAttribute("autocomplete", "off");

        const existing = input.parentElement.querySelector(".autocomplete-suggestions");
        if (existing) existing.remove();

        const suggestions = makeElement("div", "autocomplete-suggestions");
        suggestions.hidden = true;
        suggestions.setAttribute("role", "listbox");
        input.parentElement.appendChild(suggestions);

        let autocompleteItems = items;
        let activeIndex = -1;

        const close = () => {
            suggestions.replaceChildren();
            suggestions.hidden = true;
            activeIndex = -1;
            input.removeAttribute("aria-activedescendant");
        };

        const update = () => {
            const query = input.value.trim().toLocaleLowerCase("pt-BR");
            suggestions.replaceChildren();
            activeIndex = -1;
            input.removeAttribute("aria-activedescendant");

            if (!query) {
                suggestions.hidden = true;
                return;
            }

            const matches = autocompleteItems
                .filter(item => String(item.nome).toLocaleLowerCase("pt-BR").includes(query))
                .slice(0, 8);

            matches.forEach((item, index) => {
                const option = makeElement("button", "autocomplete-option", item.nome);
                option.type = "button";
                option.id = `${input.id}-autocomplete-${index}`;
                option.setAttribute("role", "option");
                option.dataset.id = item.id;
                option.addEventListener("mousedown", event => event.preventDefault());
                option.addEventListener("click", () => {
                    input.value = item.nome;
                    input.dataset.selectedId = String(item.id);
                    input.setCustomValidity("");
                    close();
                    if (options.onSelect) options.onSelect(item);
                });
                suggestions.appendChild(option);
            });

            suggestions.hidden = matches.length === 0;
        };

        input.addEventListener("input", () => {
            input.dataset.selectedId = "";
            input.setCustomValidity("");
            update();
        });

        input.addEventListener("keydown", event => {
            const optionsElements = [...suggestions.querySelectorAll(".autocomplete-option")];
            if (event.key === "Escape") {
                close();
                return;
            }
            if (!optionsElements.length) return;

            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                activeIndex = event.key === "ArrowDown"
                    ? (activeIndex + 1) % optionsElements.length
                    : (activeIndex - 1 + optionsElements.length) % optionsElements.length;
                optionsElements.forEach((option, index) => {
                    option.classList.toggle("ativo", index === activeIndex);
                });
                input.setAttribute("aria-activedescendant", optionsElements[activeIndex].id);
            }

            if (event.key === "Enter" && activeIndex >= 0) {
                event.preventDefault();
                optionsElements[activeIndex].click();
            }
        });

        input.addEventListener("blur", () => {
            window.setTimeout(close, 100);
        });

        if (options.initial) {
            input.value = options.initial.nome || "";
            input.dataset.selectedId = String(options.initial.id);
        }

        close();
        const controller = {
            close,
            update,
            setItems(nextItems) {
                autocompleteItems = nextItems;
                close();
            },
            setInitial(initial) {
                input.value = initial?.nome || "";
                input.dataset.selectedId = initial?.id === undefined
                    ? ""
                    : String(initial.id);
                input.setCustomValidity("");
                close();
            }
        };
        autocompleteControllers.set(input, controller);
        return controller;
    }

    function createProcedureItem(container, initial = {}, extra = {}) {
        const item = makeElement("div", "item-procedimento");
        const procedureField = makeElement("div", "campo");
        const procedureId = `procedimento-campo-${++procedureFieldId}`;
        const procedureLabel = makeElement("label", "", "Procedimento");
        procedureLabel.htmlFor = procedureId;
        const procedureInput = document.createElement("input");
        procedureInput.id = procedureId;
        procedureInput.type = "text";
        procedureInput.className = "procedimento-item-input";
        procedureInput.required = true;
        procedureInput.placeholder = "Digite o procedimento";
        procedureInput.setAttribute("aria-label", "Procedimento");
        procedureField.append(procedureLabel, procedureInput);

        const procedureItems = [...state.procedures];
        if (
            extra.procedure &&
            extra.procedure.id !== undefined &&
            !procedureItems.some(itemProcedimento =>
                String(itemProcedimento.id) === String(extra.procedure.id)
            )
        ) {
            procedureItems.push(extra.procedure);
        }
        setupAutocomplete(procedureInput, procedureItems, {
            initial: initial.id_procedimento !== undefined
                ? {
                    id: initial.id_procedimento,
                    nome: extra.procedure?.nome || initial.procedimento || ""
                }
                : null
        });

        const professionalField = makeElement("div", "campo");
        const professionalId = `profissional-campo-${procedureFieldId}`;
        const professionalLabel = makeElement("label", "", "Profissional");
        professionalLabel.htmlFor = professionalId;
        const professionalSelect = document.createElement("select");
        professionalSelect.id = professionalId;
        professionalSelect.className = "profissional-item-select";
        professionalSelect.required = true;
        professionalSelect.setAttribute("aria-label", "Profissional responsável");
        addSelectOptions(
            professionalSelect,
            state.professionals,
            "Selecione",
            initial.id_profissional,
            extra.professional
        );
        professionalField.append(professionalLabel, professionalSelect);

        const valueField = makeElement("div", "campo");
        const valueId = `valor-procedimento-${procedureFieldId}`;
        const valueLabel = makeElement("label", "", "Valor");
        valueLabel.htmlFor = valueId;
        const valueInput = document.createElement("input");
        valueInput.id = valueId;
        valueInput.className = "valor-item-procedimento";
        valueInput.type = "text";
        valueInput.inputMode = "decimal";
        valueInput.placeholder = "R$ 0,00";
        valueInput.required = true;
        valueInput.value = initial.valor === null || initial.valor === undefined
            ? ""
            : String(initial.valor).replace(".", ",");
        valueInput.setAttribute("aria-label", "Valor do procedimento");
        valueInput.addEventListener("input", () => {
            valueInput.setCustomValidity(
                valueInput.value.trim() && moneyToCents(valueInput.value) === null
                    ? "Informe um valor válido com até duas casas decimais."
                    : ""
            );
            updateTotals(container);
        });
        valueField.append(valueLabel, valueInput);

        const removeButton = makeElement("button", "btn-remover", "×");
        removeButton.type = "button";
        removeButton.setAttribute("aria-label", "Remover procedimento");
        removeButton.addEventListener("click", () => {
            if (container.children.length === 1) {
                procedureInput.value = "";
                procedureInput.dataset.selectedId = "";
                professionalSelect.value = "";
                valueInput.value = "";
            } else {
                item.remove();
            }
            updateTotals(container);
        });

        item.append(procedureField, professionalField, valueField, removeButton);
        container.appendChild(item);
        return item;
    }

    function totalCents(container) {
        let total = 0;
        container.querySelectorAll(".valor-item-procedimento").forEach(input => {
            const cents = moneyToCents(input.value);
            if (cents !== null) total += cents;
        });
        return total;
    }

    function updateSignalDisplay(container, enabled, percentInput, field, valueLabel) {
        field.hidden = !enabled.checked;
        percentInput.required = enabled.checked;
        const percent = Number(percentInput.value);
        const total = totalCents(container);
        const basisPoints = Number.isFinite(percent) ? Math.round(percent * 100) : 0;
        const signalCents = Math.round(total * basisPoints / 10000);
        valueLabel.textContent = `Valor do sinal: ${formatCurrency(signalCents)}`;
    }

    function updateTotals(container) {
        const total = totalCents(container);
        if (container === createProcedures) {
            createTotal.value = formatCurrency(total);
            updateSignalDisplay(
                createProcedures,
                createSignalEnabled,
                createSignalPercent,
                createSignalField,
                createSignalValue
            );
        } else if (container === editProcedures) {
            editTotal.value = formatCurrency(total);
            updateSignalDisplay(
                editProcedures,
                editSignalEnabled,
                editSignalPercent,
                editSignalField,
                editSignalValue
            );
        }
    }

    function currentProcedureValues(container) {
        return [...container.querySelectorAll(".item-procedimento")].map(item => {
            const valueCents = moneyToCents(
                item.querySelector(".valor-item-procedimento").value
            );
            const procedureInput = item.querySelector(".procedimento-item-input");
            return {
                id_procedimento: Number(procedureInput.dataset.selectedId),
                id_profissional: Number(item.querySelector(".profissional-item-select").value),
                valor: valueCents === null ? null : valueCents / 100
            };
        });
    }

    function normalizedProcedureName(name) {
        return String(name).trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
    }

    async function resolveProcedureId(input) {
        const name = input.value.trim().replace(/\s+/g, " ");
        if (!name || Array.from(name).length > 150) {
            input.setCustomValidity("Informe um nome de procedimento válido com até 150 caracteres.");
            input.reportValidity();
            return null;
        }

        const selectedId = Number(input.dataset.selectedId);
        if (Number.isInteger(selectedId) && selectedId > 0) return selectedId;

        const normalizedName = normalizedProcedureName(name);
        const existing = state.procedures.find(
            procedure => normalizedProcedureName(procedure.nome) === normalizedName
        );
        if (existing) {
            input.dataset.selectedId = String(existing.id);
            input.setCustomValidity("");
            return Number(existing.id);
        }

        try {
            const result = await apiRequest("/procedimentos", {
                method: "POST",
                body: { nome: name }
            });
            const procedure = result?.procedimento;
            if (!procedure || !Number.isInteger(Number(procedure.id))) {
                throw new Erro("O servidor não retornou o procedimento cadastrado.");
            }

            state.procedures.push({
                id: Number(procedure.id),
                nome: procedure.nome || name
            });
            input.dataset.selectedId = String(procedure.id);
            input.setCustomValidity("");
            return Number(procedure.id);
        } catch (error) {
            const catalog = await apiRequest("/procedimentos").catch(() => null);
            if (Array.isArray(catalog)) {
                state.procedures = catalog;
                const matchingProcedure = catalog.find(
                    procedure => normalizedProcedureName(procedure.nome) === normalizedName
                );
                if (matchingProcedure) {
                    input.dataset.selectedId = String(matchingProcedure.id);
                    input.setCustomValidity("");
                    return Number(matchingProcedure.id);
                }
            }
            throw error;
        }
    }

    async function resolveProcedureIds(container) {
        const inputs = [...container.querySelectorAll(".procedimento-item-input")];
        for (const input of inputs) {
            const id = await resolveProcedureId(input);
            if (id === null) return false;
        }
        return true;
    }

    function validatePeriod(start, end) {
        end.setCustomValidity("");
        if (start.value && end.value && end.value <= start.value) {
            end.setCustomValidity("O horário de término deve ser posterior ao início.");
            end.reportValidity();
            return false;
        }
        return true;
    }

    function setOverlayOpen(overlay, isOpen) {
        overlay.classList.toggle("abrir", isOpen);
        document.body.style.overflow = isOpen ? "hidden" : "";
    }

    function resetCreateForm() {
        createForm.reset();
        showMessage(createError, "");
        createProcedures.replaceChildren();
        createClient.value = "";
        createClient.dataset.selectedId = "";
        setupAutocomplete(createClient, state.clients);
        createDate.min = localDate();
        createDate.value = state.selectedDate < localDate() ? localDate() : state.selectedDate;
        createSignalField.hidden = true;
        createSignalPercent.required = false;
        createProcedureItem(createProcedures);
        updateTotals(createProcedures);
    }

    async function addCreateProcedure() {
        showMessage(createError, "");
        const catalogsReady = await carregarCatalogos();
        if (!catalogsReady || !state.professionals.length) {
            showCatalogError(createError);
            return;
        }
        createProcedureItem(createProcedures);
    }

    async function openCreateModal() {
        resetCreateForm();
        setOverlayOpen(overlayCreate, true);
        if (!state.catalogsReady) {
            const catalogsReady = await carregarCatalogos();
            const hasUserInput = createClient.value ||
                createProcedures.querySelector(".procedimento-item-input")?.value ||
                createStartTime.value ||
                createEndTime.value;
            if (
                catalogsReady &&
                overlayCreate.classList.contains("abrir") &&
                !hasUserInput
            ) {
                resetCreateForm();
            } else if (!catalogsReady && overlayCreate.classList.contains("abrir")) {
                showCatalogError(createError);
            }
        }
    }

    function closeCreateModal() {
        setOverlayOpen(overlayCreate, false);
        resetCreateForm();
    }

    function appendDetailField(container, label, value, className = "") {
        const item = makeElement(
            "div",
            `item-relatorio${className ? ` ${className}` : ""}`
        );
        item.append(
            makeElement("span", "rotulo-relatorio", label),
            makeElement("p", "", value || "Não informado")
        );
        container.appendChild(item);
    }

    function signalReceivedCents(appointment) {
        return appointment.recebimentos
            .filter(receipt => receipt.tipo === "sinal")
            .reduce((sum, receipt) => sum + (moneyToCents(receipt.valor) || 0), 0);
    }

    function renderAppointmentDetails(appointment) {
        detailsSection.replaceChildren();
        const reportHeader = makeElement("header", "cabecalho-relatorio");
        const reportIdentity = makeElement("div", "identificacao-relatorio");
        reportIdentity.appendChild(makeElement("p", "titulo-relatorio", "Relatório do atendimento"));
        reportHeader.append(
            reportIdentity,
            makeElement("span", `status-relatorio status-${statusClass(appointment.status)}`,
                statusForDisplay(appointment.status))
        );

        const identification = makeElement("section", "secao-relatorio");
        identification.appendChild(makeElement("h2", "titulo-secao-relatorio", "Identificação do atendimento"));
        const identificationGrid = makeElement("div", "grade-relatorio");
        appendDetailField(identificationGrid, "Cliente", appointment.cliente);
        appendDetailField(identificationGrid, "Data", dateForDisplay(appointment.data));
        appendDetailField(
            identificationGrid,
            "Horário",
            `${String(appointment.horario_inicio).slice(0, 5)} - ${String(appointment.horario_fim).slice(0, 5)}`
        );
        appendDetailField(identificationGrid, "Status", statusForDisplay(appointment.status));
        identification.appendChild(identificationGrid);

        const procedures = makeElement("section", "secao-relatorio");
        procedures.appendChild(makeElement("h2", "titulo-secao-relatorio", "Procedimentos realizados"));
        const procedureList = makeElement("div", "lista-procedimentos-relatorio");
        if (appointment.procedimentos.length) {
            appointment.procedimentos.forEach(procedure => {
                const row = makeElement("div", "linha-procedimento-relatorio");
                row.append(
                    makeElement("div", "nome-procedimento-relatorio", procedure.procedimento),
                    makeElement("div", "profissional-procedimento-relatorio", procedure.profissional),
                    makeElement("strong", "valor-procedimento-relatorio",
                        formatCurrency(moneyToCents(procedure.valor) || 0))
                );
                procedureList.appendChild(row);
            });
        } else {
            procedureList.appendChild(makeElement("p", "texto-relatorio-vazio", "Nenhum procedimento registrado."));
        }
        procedures.appendChild(procedureList);

        const summary = makeElement("section", "secao-relatorio");
        summary.appendChild(makeElement("h2", "titulo-secao-relatorio", "Resumo financeiro"));
        const summaryGrid = makeElement("div", "grade-relatorio grade-financeira");
        appendDetailField(summaryGrid, "Valor total",
            formatCurrency(moneyToCents(appointment.valor) || 0), "destaque-financeiro");
        appendDetailField(
            summaryGrid,
            "Sinal configurado",
            Number(appointment.percentual_sinal) > 0
                ? `${Number(appointment.percentual_sinal)}% — ${formatCurrency(moneyToCents(appointment.valor_sinal) || 0)}`
                : "Não configurado"
        );
        appendDetailField(summaryGrid, "Total recebido",
            formatCurrency(moneyToCents(appointment.financeiro.total_recebido) || 0));
        appendDetailField(summaryGrid, "Total devolvido",
            formatCurrency(moneyToCents(appointment.financeiro.total_devolvido) || 0));
        appendDetailField(summaryGrid, "Devoluções pendentes",
            formatCurrency(moneyToCents(appointment.financeiro.total_devolucao_pendente) || 0));
        if (appointment.financeiro.saldo_restante !== null) {
            appendDetailField(summaryGrid, "Saldo restante",
                formatCurrency(moneyToCents(appointment.financeiro.saldo_restante) || 0), "destaque-financeiro");
        }
        appendDetailField(summaryGrid, "Status da conta",
            `${statusForDisplay(appointment.conta.status)} — criada em ${dateTimeForDisplay(appointment.conta.data_criacao)}`);
        summary.appendChild(summaryGrid);

        const history = makeElement("section", "secao-relatorio");
        history.appendChild(makeElement("h2", "titulo-secao-relatorio", "Histórico financeiro"));
        const historyList = makeElement("div", "historico-financeiro");

        appointment.recebimentos.forEach(receipt => {
            const row = makeElement("div", "linha-historico");
            row.append(
                makeElement("div", "tipo-historico",
                    receipt.tipo === "sinal" ? "Sinal" : "Pagamento"),
                makeElement("strong", "valor-historico",
                    formatCurrency(moneyToCents(receipt.valor) || 0)),
                makeElement("div", "detalhe-historico",
                    `${paymentMethodForDisplay(receipt.forma_pagamento)} — ${dateTimeForDisplay(receipt.data_recebimento)}`)
            );
            historyList.appendChild(row);
        });

        appointment.devolucoes.forEach(refund => {
            const row = makeElement("div", "linha-historico devolucao-historico");
            row.append(
                makeElement("div", "tipo-historico",
                    `Devolução — ${statusForDisplay(refund.status)}`),
                makeElement("strong", "valor-historico",
                    formatCurrency(moneyToCents(refund.valor) || 0)),
                makeElement("div", "detalhe-historico",
                    refund.data_devolucao
                        ? `Realizada em ${dateTimeForDisplay(refund.data_devolucao)}`
                        : `Criada em ${dateTimeForDisplay(refund.data_criacao)}`)
            );
            if (refund.status === "pendente") {
                const button = makeElement("button", "btn-realizar-devolucao", "Registrar devolução");
                button.type = "button";
                row.appendChild(button);
                button.addEventListener("click", () => realizarDevolucao(refund, button));
            }
            historyList.appendChild(row);
        });

        if (!appointment.recebimentos.length && !appointment.devolucoes.length) {
            historyList.appendChild(makeElement("p", "texto-relatorio-vazio", "Nenhum movimento financeiro."));
        }
        history.appendChild(historyList);

        const observations = makeElement("section", "secao-relatorio");
        observations.appendChild(makeElement("h2", "titulo-secao-relatorio", "Observações"));
        observations.appendChild(makeElement(
            "p",
            "texto-observacoes",
            appointment.observacoes || "Nenhuma observação registrada."
        ));

        detailsSection.append(reportHeader, identification, procedures, summary, history, observations);
    }

    function showDetailsActions(appointment) {
        const hasReceipts = appointment.recebimentos.length > 0;
        const hasRefunds = appointment.devolucoes.length > 0;
        const hasPendingRefund =
            appointment.conta.status === "devolucao_pendente" ||
            appointment.devolucoes.some(refund => refund.status === "pendente");
        const editable = ["nao_iniciado", "em_andamento"].includes(appointment.status);
        const removable = appointment.status === "nao_iniciado" && !hasReceipts && !hasRefunds;
        const cancellable = appointment.status === "nao_iniciado" && hasReceipts;
        const payable =
            appointment.status !== "cancelado" &&
            !hasPendingRefund &&
            appointment.conta.status !== "encerrado" &&
            appointment.financeiro.saldo_restante !== null &&
            moneyToCents(appointment.financeiro.saldo_restante) > 0;

        editButton.hidden = true;
        deleteButton.hidden = !removable;
        cancelAppointmentButton.hidden = !cancellable;
        openPaymentButton.hidden = !payable;
    }

    function fillEditForm(appointment) {
        const extraClient = {
            id: appointment.cliente_id,
            nome: appointment.cliente
        };
        const editClientItems = [...state.clients];
        if (!editClientItems.some(client => String(client.id) === String(extraClient.id))) {
            editClientItems.push(extraClient);
        }
        setupAutocomplete(editClient, editClientItems, {
            initial: extraClient
        });
        editDate.value = appointment.data;
        editStartTime.value = String(appointment.horario_inicio).slice(0, 5);
        editEndTime.value = String(appointment.horario_fim).slice(0, 5);
        editObservations.value = appointment.observacoes || "";
        editSignalPercent.value = String(Number(appointment.percentual_sinal));
        editSignalEnabled.checked = Number(appointment.percentual_sinal) > 0;
        editProcedures.replaceChildren();

        appointment.procedimentos.forEach(procedure => {
            createProcedureItem(editProcedures, procedure, {
                procedure: {
                    id: procedure.id_procedimento,
                    nome: procedure.procedimento
                },
                professional: {
                    id: procedure.id_profissional,
                    nome: procedure.profissional
                }
            });
        });

        updateTotals(editProcedures);
        configureEditPermissions(appointment);
    }

    function configureEditPermissions(appointment) {
        const pendingRefund =
            appointment.conta.status === "devolucao_pendente" ||
            appointment.devolucoes.some(refund => refund.status === "pendente");
        const inProgress = appointment.status === "em_andamento";
        const receivedSignal = signalReceivedCents(appointment) > 0;

        editClient.disabled = pendingRefund || inProgress;
        editDate.disabled = false;
        editStartTime.disabled = false;
        editEndTime.disabled = false;
        editObservations.disabled = false;
        editSignalEnabled.disabled = pendingRefund || inProgress || receivedSignal;
        editSignalPercent.disabled = pendingRefund || inProgress || receivedSignal;
        editProcedures.querySelectorAll("select, input, button").forEach(field => {
            field.disabled = false;
        });
        editAddProcedure.hidden = false;
        editAddProcedure.disabled = !state.procedures.length || !state.professionals.length;
        editSignalField.hidden = !editSignalEnabled.checked;
    }

    function setEditingMode(editing) {
        state.editing = editing;
        editFields.hidden = !editing;
        detailsSection.hidden = editing;
        if (editing) {
            configureEditPermissions(state.currentDetail);
        } else {
            editFields.querySelectorAll("input, select, textarea, button").forEach(field => {
                field.disabled = true;
            });
        }
        showMessage(detailsMessage, "");
        editTitle.textContent = editing ? "Editar agendamento" : "Detalhes do atendimento";
        editButton.hidden = true;
        saveEditButton.hidden = !editing;
        closeDetailsButton.hidden = editing;
        deleteButton.hidden = editing;
        cancelAppointmentButton.hidden = editing;
        openPaymentButton.hidden = editing;
    }

    async function openDetails(appointmentId, preserveAgendaMessage = false) {
        if (!preserveAgendaMessage) showMessage(agendaMessage, "");
        try {
            const appointment = await apiRequest(
                `/agendamentos/${encodeURIComponent(appointmentId)}`
            );
            state.currentDetail = appointment;
            const isEditable = ["nao_iniciado", "em_andamento"].includes(appointment.status);
            state.editing = isEditable;
            editTitle.textContent = isEditable ? "Editar agendamento" : "Detalhes do atendimento";
            showMessage(detailsMessage, "");
            renderAppointmentDetails(appointment);
            fillEditForm(appointment);
            setEditingMode(isEditable);
            showDetailsActions(appointment);
            setOverlayOpen(overlayDetails, true);
            return true;
        } catch (error) {
            tratarErro(
                agendaMessage,
                error,
                "Não foi possível carregar os detalhes do agendamento.",
                preserveAgendaMessage
                    ? "A operação foi concluída, mas não foi possível atualizar os detalhes: "
                    : "",
                preserveAgendaMessage ? "warning" : "error"
            );
            return false;
        }
    }

    async function refreshAfterOperation(appointmentId = null) {
        const agendaUpdated = await carregarAgendamentos();
        if (!agendaUpdated) {
            state.currentDetail = null;
            setOverlayOpen(overlayDetails, false);
            showMessage(
                agendaMessage,
                "Não foi possível atualizar a Agenda. Recarregue a página para consultar o estado atual.",
                "warning"
            );
            return false;
        }

        showMessage(agendaMessage, "");
        if (appointmentId !== null) {
            try {
                const appointment = await apiRequest(
                    `/agendamentos/${encodeURIComponent(appointmentId)}`
                );
                state.currentDetail = appointment;
                const isEditable = ["nao_iniciado", "em_andamento"].includes(appointment.status);
                state.editing = isEditable;
                renderAppointmentDetails(appointment);
                fillEditForm(appointment);
                setEditingMode(isEditable);
                showDetailsActions(appointment);
            } catch (error) {
                state.currentDetail = null;
                detailsSection.replaceChildren();
                setOverlayOpen(overlayDetails, false);
                tratarErro(
                    agendaMessage,
                    error,
                    "A operação foi concluída, mas não foi possível atualizar os detalhes.",
                    "A operação foi concluída, mas não foi possível atualizar os detalhes: ",
                    "warning"
                );
            }
        }
        return true;
    }

    async function performStatusAction(button, appointmentId, action) {
        const appointment = state.appointments.find(
            item => String(item.id) === String(appointmentId)
        );
        if (!appointment) return;

        const isStarting = action === "iniciar";
        if (!isStarting && !window.confirm("Deseja concluir este atendimento?")) return;

        button.disabled = true;
        try {
            await apiRequest(
                `/agendamentos/${encodeURIComponent(appointmentId)}/${action}`,
                { method: "POST" }
            );
            await refreshAfterOperation();
        } catch (error) {
            tratarErro(
                agendaMessage,
                error,
                "Não foi possível alterar o status do agendamento."
            );
            button.disabled = false;
        }
    }

    function populatePaymentSummary(appointment) {
        paymentSummaryClient.textContent = appointment.cliente;
        paymentSummaryProcedures.replaceChildren();
        paymentSummaryCount.textContent =
            `${appointment.procedimentos.length} ${appointment.procedimentos.length === 1 ? "item" : "itens"}`;

        appointment.procedimentos.forEach(procedure => {
            const item = makeElement("li");
            item.append(
                makeElement("span", "", procedure.procedimento),
                makeElement("span", "", formatCurrency(moneyToCents(procedure.valor) || 0))
            );
            paymentSummaryProcedures.appendChild(item);
        });

        paymentSummaryBalance.textContent = appointment.financeiro.saldo_restante === null
            ? "Não aplicável"
            : formatCurrency(moneyToCents(appointment.financeiro.saldo_restante) || 0);

        const signalOption = paymentType.querySelector('option[value="sinal"]');
        const signalRemaining =
            (moneyToCents(appointment.valor_sinal) || 0) - signalReceivedCents(appointment);
        const signalAllowed =
            signalRemaining > 0 &&
            appointment.status !== "concluido" &&
            appointment.status !== "cancelado";
        signalOption.hidden = !signalAllowed;
        signalOption.disabled = !signalAllowed;
        paymentType.value = signalAllowed ? "sinal" : "pagamento";
    }

    function renderPaymentHistory(receipts) {
        paymentHistory.replaceChildren();
        paymentHistoryCount.textContent = String(receipts.length);

        if (!receipts.length) {
            paymentHistory.appendChild(makeElement(
                "p",
                "historico-recebimentos-vazio",
                "Nenhum recebimento registrado."
            ));
            return;
        }

        receipts.forEach(receipt => {
            const item = makeElement("article", "item-historico-recebimento");
            item.append(
                makeElement(
                    "span",
                    "tipo-historico-recebimento",
                    receipt.tipo === "sinal" ? "Sinal" : "Pagamento"
                ),
                makeElement(
                    "strong",
                    "valor-historico-recebimento",
                    formatCurrency(moneyToCents(receipt.valor) || 0)
                ),
                makeElement(
                    "span",
                    "detalhe-historico-recebimento",
                    `${paymentMethodForDisplay(receipt.forma_pagamento)} • ${dateTimeForDisplay(receipt.data_recebimento)}`
                )
            );
            paymentHistory.appendChild(item);
        });
    }

    function openPaymentModal(appointment) {
        state.currentDetail = appointment;
        paymentForm.reset();
        showMessage(paymentError, "");
        populatePaymentSummary(appointment);
        renderPaymentHistory(appointment.recebimentos);
        setOverlayOpen(overlayDetails, false);
        setOverlayOpen(paymentOverlay, true);
    }

    function closePaymentModal() {
        setOverlayOpen(paymentOverlay, false);
        paymentForm.reset();
        showMessage(paymentError, "");
    }

    async function realizarDevolucao(refund, button) {
        if (!window.confirm("Confirma que esta devolução já foi realizada?")) return;
        button.disabled = true;

        try {
            await apiRequest(
                `/devolucoes/${encodeURIComponent(refund.id_devolucao)}/realizar`,
                { method: "PATCH" }
            );
            await refreshAfterOperation(state.currentDetail.id);
        } catch (error) {
            tratarErro(
                detailsMessage,
                error,
                "Não foi possível registrar a devolução."
            );
            button.disabled = false;
        }
    }

    async function deleteAppointment() {
        const appointment = state.currentDetail;
        if (!appointment || !window.confirm("Deseja excluir este agendamento?")) return;
        deleteButton.disabled = true;

        try {
            await apiRequest(
                `/agendamentos/${encodeURIComponent(appointment.id)}`,
                { method: "DELETE" }
            );
            setOverlayOpen(overlayDetails, false);
            state.currentDetail = null;
            await refreshAfterOperation();
        } catch (error) {
            tratarErro(
                detailsMessage,
                error,
                "Não foi possível excluir o agendamento."
            );
            deleteButton.disabled = false;
        }
    }

    async function cancelAppointment() {
        const appointment = state.currentDetail;
        if (!appointment || !window.confirm("Deseja cancelar este agendamento?")) return;
        cancelAppointmentButton.disabled = true;

        try {
            await apiRequest(
                `/agendamentos/${encodeURIComponent(appointment.id)}/cancelar`,
                { method: "POST" }
            );
            setOverlayOpen(overlayDetails, false);
            state.currentDetail = null;
            const refreshed = await refreshAfterOperation();
            if (refreshed) {
                showMessage(agendaMessage, "Agendamento cancelado com sucesso.", "success");
            }
        } catch (error) {
            tratarErro(
                detailsMessage,
                error,
                "Não foi possível cancelar o agendamento."
            );
            cancelAppointmentButton.disabled = false;
        }
    }

    async function appointmentBody(isEdit = false) {
        const clientInput = isEdit ? editClient : createClient;
        const procedureContainer = isEdit ? editProcedures : createProcedures;
        const dateInput = isEdit ? editDate : createDate;
        const startInput = isEdit ? editStartTime : createStartTime;
        const endInput = isEdit ? editEndTime : createEndTime;
        const signalEnabled = isEdit ? editSignalEnabled : createSignalEnabled;
        const signalPercent = isEdit ? editSignalPercent : createSignalPercent;

        const procedureItems = [...procedureContainer.querySelectorAll(".item-procedimento")];
        const hasInvalidProcedureData = procedureItems.some(item => {
            const professionalValue = Number(
                item.querySelector(".profissional-item-select").value
            );
            const value = moneyToCents(
                item.querySelector(".valor-item-procedimento").value
            );
            return !Number.isInteger(professionalValue) ||
                professionalValue <= 0 ||
                value === null;
        });
        if (!procedureItems.length || hasInvalidProcedureData) {
            showMessage(
                isEdit ? detailsMessage : createError,
                "Informe ao menos um procedimento, seu profissional e valor."
            );
            return null;
        }

        if (!await resolveProcedureIds(procedureContainer)) return null;
        const procedures = currentProcedureValues(procedureContainer);

        if (!validatePeriod(startInput, endInput)) return null;
        if (!procedures.length || procedures.some(item =>
            !Number.isInteger(item.id_procedimento) ||
            item.id_procedimento <= 0 ||
            !Number.isInteger(item.id_profissional) ||
            item.id_profissional <= 0 ||
            item.valor === null
        )) {
            showMessage(isEdit ? detailsMessage : createError, "Informe ao menos um procedimento, seu profissional e valor.");
            return null;
        }

        const body = {
            id_cliente: Number(clientInput.dataset.selectedId),
            data: dateInput.value,
            horario_inicio: startInput.value,
            horario_fim: endInput.value,
            observacao: (isEdit ? editObservations : document.getElementById("observacoes-agendamento")).value.trim(),
            procedimentos: procedures
        };

        if (signalEnabled.checked) {
            const percent = Number(signalPercent.value);
            if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
                showMessage(
                    isEdit ? detailsMessage : createError,
                    "Informe um percentual de sinal entre 0 e 100."
                );
                signalPercent.focus();
                return null;
            }
            body.percentual_sinal = percent;
        } else if (!isEdit || state.currentDetail.status === "nao_iniciado") {
            body.percentual_sinal = 0;
        }

        if (isEdit && state.currentDetail.status === "nao_iniciado") {
            const signalAlreadyReceived = signalReceivedCents(state.currentDetail) > 0;
            if (signalAlreadyReceived) {
                delete body.percentual_sinal;
            }
        }

        if (!Number.isInteger(body.id_cliente) || body.id_cliente <= 0) {
            showMessage(isEdit ? detailsMessage : createError, "Selecione um cliente cadastrado.");
            return null;
        }

        return body;
    }

    createForm.addEventListener("submit", async event => {
        event.preventDefault();
        showMessage(createError, "");

        if (!createForm.reportValidity()) return;
        const submitButton = createForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        try {
            const body = await appointmentBody();
            if (!body) return;
            await apiRequest("/agendamentos", {
                method: "POST",
                body
            });
            closeCreateModal();
            await refreshAfterOperation();
        } catch (error) {
            tratarErro(
                createError,
                error,
                "Não foi possível cadastrar o agendamento."
            );
        } finally {
            submitButton.disabled = false;
        }
    });

    detailsForm.addEventListener("submit", async event => {
        event.preventDefault();
        showMessage(detailsMessage, "");
        if (!state.currentDetail || !state.editing) return;
        if (!detailsForm.reportValidity()) return;

        saveEditButton.disabled = true;
        try {
            const body = await appointmentBody(true);
            if (!body) return;
            const path = `/agendamentos/${encodeURIComponent(state.currentDetail.id)}`;
            try {
                await apiRequest(path, { method: "PUT", body });
            } catch (error) {
                const confirmation = error.payload?.confirmacao;
                if (error.payload?.codigo !== "CONFIRMACAO_DEVOLUCAO_NECESSARIA" || !confirmation) throw error;
                const before = formatCurrency(confirmation.anterior_centavos);
                const after = formatCurrency(confirmation.novo_centavos);
                const action = confirmation.novo_centavos === 0
                    ? "A devolução pendente será excluída."
                    : confirmation.novo_centavos > confirmation.anterior_centavos
                        ? "O valor da devolução aumentará."
                        : "O valor da devolução diminuirá.";
                if (!window.confirm(`Devolução pendente antes: ${before}\nNovo valor: ${after}\n${action}\n\nConfirma salvar a edição?`)) return;
                body.confirmacao_devolucao = confirmation;
                await apiRequest(path, { method: "PUT", body });
            }
            const appointmentId = state.currentDetail.id;
            setOverlayOpen(overlayDetails, false);
            state.editing = false;
            await refreshAfterOperation(appointmentId);
        } catch (error) {
            tratarErro(
                detailsMessage,
                error,
                "Não foi possível salvar as alterações do agendamento."
            );
        } finally {
            saveEditButton.disabled = false;
        }
    });

    paymentForm.addEventListener("submit", async event => {
        event.preventDefault();
        showMessage(paymentError, "");
        if (!paymentForm.reportValidity() || !state.currentDetail) return;

        const amountCents = moneyToCents(paymentAmount.value);
        if (amountCents === null || amountCents <= 0) {
            showMessage(paymentError, "Informe um valor recebido válido.");
            paymentAmount.focus();
            return;
        }

        const appointmentId = state.currentDetail.id;
        const submitButton = document.getElementById("confirmarPagamento");
        submitButton.disabled = true;
        try {
            await apiRequest(
                `/agendamentos/${encodeURIComponent(appointmentId)}/recebimentos`,
                {
                    method: "POST",
                    body: {
                        valor: amountCents / 100,
                        tipo: paymentType.value,
                        forma_pagamento: paymentMethod.value
                    }
                }
            );
            const appointment = await apiRequest(
                `/agendamentos/${encodeURIComponent(appointmentId)}`
            );
            state.currentDetail = appointment;
            populatePaymentSummary(appointment);
            renderPaymentHistory(appointment.recebimentos);
            paymentAmount.value = "";
            await refreshAfterOperation();
        } catch (error) {
            tratarErro(
                paymentError,
                error,
                "Não foi possível registrar o recebimento."
            );
        } finally {
            submitButton.disabled = false;
        }
    });

    document.getElementById("abrir-modal").addEventListener("click", openCreateModal);
    document.getElementById("fechar-modal").addEventListener("click", closeCreateModal);
    document.getElementById("cancelar-agendamento").addEventListener("click", closeCreateModal);
    createSignalEnabled.addEventListener("change", () => updateTotals(createProcedures));
    createSignalPercent.addEventListener("input", () => updateTotals(createProcedures));
    editAddProcedure.addEventListener("click", () => createProcedureItem(editProcedures));
    editSignalEnabled.addEventListener("change", () => updateTotals(editProcedures));
    editSignalPercent.addEventListener("input", () => updateTotals(editProcedures));

    document.querySelectorAll(".fechar-modal-edt").forEach(button => {
        button.addEventListener("click", () => setOverlayOpen(overlayDetails, false));
    });
    closeDetailsButton.addEventListener("click", () => setOverlayOpen(overlayDetails, false));
    editButton.addEventListener("click", () => {
        if (!state.currentDetail) return;
        setEditingMode(true);
    });
    deleteButton.addEventListener("click", deleteAppointment);
    cancelAppointmentButton.addEventListener("click", cancelAppointment);
    openPaymentButton.addEventListener("click", () => {
        if (state.currentDetail) openPaymentModal(state.currentDetail);
    });

    document.getElementById("fechar-cobranca").addEventListener("click", closePaymentModal);

    [overlayCreate, overlayDetails, paymentOverlay].forEach(overlay => {
        overlay.addEventListener("click", event => {
            if (event.target !== overlay) return;
            if (overlay === overlayCreate) closeCreateModal();
            else if (overlay === paymentOverlay) closePaymentModal();
            else setOverlayOpen(overlayDetails, false);
        });
    });

    agenda.addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const card = button.closest(".linha-cliente");
        if (!card) return;
        const appointmentId = card.dataset.id;

        if (button.dataset.action === "details") {
            openDetails(appointmentId);
            return;
        }

        if (button.dataset.action === "status") {
            const appointment = state.appointments.find(
                item => String(item.id) === String(appointmentId)
            );
            if (!appointment) return;
            const action = appointment.status === "nao_iniciado" ? "iniciar" : "concluir";
            performStatusAction(button, appointmentId, action);
        }
    });

    function setSelectedDate(value) {
        if (!value) return;
        state.selectedDate = value;
        updateDateLabel();
        renderAgenda();
    }

    function moveSelectedDate(days) {
        const [year, month, day] = state.selectedDate.split("-").map(Number);
        setSelectedDate(localDate(new Date(year, month - 1, day + days)));
    }

    document.getElementById("dia-anterior").addEventListener("click", () => {
        moveSelectedDate(-1);
    });
    document.getElementById("proximo-dia").addEventListener("click", () => {
        moveSelectedDate(1);
    });
    selectedDateInput.addEventListener("change", () => {
        setSelectedDate(selectedDateInput.value);
    });

    updateDateLabel();
    carregarCatalogos();
    carregarAgendamentos();
})();
