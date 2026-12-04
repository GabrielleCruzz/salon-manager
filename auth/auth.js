const authTabs = document.querySelectorAll(".auth-tab");
const loginPanel = document.querySelector("#login-panel");
const registerPanel = document.querySelector("#register-panel");
const recoveryPanel = document.querySelector("#recovery-panel");
const authDescription = document.querySelector("#auth-description");
const confirmPassword = document.querySelector("#confirm-password");
const registerPassword = document.querySelector("#register-password");
const passwordError = document.querySelector("#password-error");
const confirmPasswordError = document.querySelector("#confirm-password-error");

function showView(view) {
    const isRecovery = view === "recovery";
    const isRegister = view === "register";

    loginPanel.hidden = isRecovery || isRegister;
    registerPanel.hidden = isRecovery || !isRegister;
    recoveryPanel.hidden = !isRecovery;
    document.querySelector(".auth-tabs").hidden = isRecovery;
    authDescription.textContent = isRecovery
        ? "Recupere o acesso à sua conta"
        : isRegister
            ? "Comece a organizar seu salão em um só lugar."
            : "Entre para cuidar de cada detalhe do seu salão.";

    authTabs.forEach((tab) => {
        const isActive = tab.dataset.view === view;
        tab.classList.toggle("is-active", isActive);
        tab.setAttribute("aria-selected", String(isActive));
        tab.tabIndex = isActive ? 0 : -1;
    });

    document.querySelector("#login-feedback").textContent = "";
    document.querySelector("#register-feedback").textContent = "";
    document.querySelector("#recovery-feedback").textContent = "";
}

authTabs.forEach((tab) => {
    tab.addEventListener("click", () => showView(tab.dataset.view));
});

document.querySelector("#forgot-link").addEventListener("click", () => {
    showView("recovery");
    document.querySelector("#recovery-email").focus();
});

document.querySelector("#back-to-login").addEventListener("click", () => {
    showView("login");
    document.querySelector("#login-email").focus();
});

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.passwordToggle);
        const isVisible = input.type === "text";
        const icon = button.querySelector("i");

        input.type = isVisible ? "password" : "text";
        button.setAttribute("aria-pressed", String(!isVisible));
        button.setAttribute("aria-label", isVisible ? "Mostrar senha" : "Ocultar senha");
        icon.classList.toggle("ti-eye", isVisible);
        icon.classList.toggle("ti-eye-off", !isVisible);
    });
});

function validatePassword() {
    if (registerPassword.value.length < 6) {
        passwordError.textContent = "A senha deve ter pelo menos 6 caracteres.";
    } else {
        passwordError.textContent = "";
    }
}

function validatePasswordMatch() {
    if (confirmPassword.value && confirmPassword.value !== registerPassword.value) { // se tiver algo escrito no campo e for diferente do primeiro campo de senha
        confirmPasswordError.textContent = "As senhas não coincidem.";
    } else {
        confirmPasswordError.textContent = "";
    }
}
// Verifica a senha e a confirmação sempre que algum dos campos é alterado.
registerPassword.addEventListener("input", () => {
    validatePassword();
    validatePasswordMatch();
});

confirmPassword.addEventListener("input", validatePasswordMatch);

function formatPhoneNumber(value) {
    const digits = value.replace(/\D/g, "").slice(0, 11);
    const areaCode = digits.slice(0, 2);
    const subscriber = digits.slice(2);
    const prefixLength = digits.length > 10 ? 5 : 4;

    if (subscriber.length > prefixLength) {
        return `(${areaCode}) ${subscriber.slice(0, prefixLength)}-${subscriber.slice(prefixLength)}`;
    }

    return `${areaCode.length === 2 ? `(${areaCode})` : areaCode ? `(${areaCode}` : ""}${subscriber ? ` ${subscriber}` : ""}`;
}

const phoneInput = document.querySelector("#register-phone");

phoneInput.addEventListener("input", () => {
    const digitsBeforeCursor = phoneInput.value
        .slice(0, phoneInput.selectionStart)
        .replace(/\D/g, "").length;

    phoneInput.value = formatPhoneNumber(phoneInput.value);

    let cursorPosition = 0;
    let digitsCounted = 0;
    while (cursorPosition < phoneInput.value.length && digitsCounted < digitsBeforeCursor) {
        if (/\d/.test(phoneInput.value[cursorPosition])) digitsCounted++;
        cursorPosition++;
    }

    phoneInput.setSelectionRange(cursorPosition, cursorPosition);
});

registerPanel.addEventListener("submit", async (event) => {
    event.preventDefault();

    const nome = document.querySelector("#company-name").value;
    const telefone = phoneInput.value;
    const email = document.querySelector("#register-email").value;
    const senha = registerPassword.value;
    const confirmarSenha = confirmPassword.value;

    const feedback = document.querySelector("#register-feedback");

    feedback.textContent = "Cadastrando conta...";

    try {
        const resposta = await fetch("http://localhost:3000/usuarios", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                nome,
                telefone,
                email,
                senha,
                confirmarSenha
            })
        });

        const dados = await resposta.json();

        feedback.textContent = dados.mensagem;

        if (resposta.ok) {
            registerPanel.reset();
        }

    } catch (erro) {
        console.error("Erro ao cadastrar:", erro);
        feedback.textContent = "Não foi possível conectar ao servidor.";
    }
});

// Fazer login
loginPanel.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.querySelector("#login-email").value;
    const senha = document.querySelector("#login-password").value;
    const feedback = document.querySelector("#login-feedback");

    feedback.textContent = "Verificando seus dados...";

    try {
        const resposta = await fetch("http://localhost:3000/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email,
                senha
            })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            feedback.textContent = dados.mensagem;
            return;
        }

        localStorage.setItem("salonManager.token.v1", dados.token);

        window.location.href = "painel.html";

    } catch (erro) {
        console.error("Erro ao fazer login:", erro);
        feedback.textContent = "Não foi possível conectar ao servidor.";
    }
});