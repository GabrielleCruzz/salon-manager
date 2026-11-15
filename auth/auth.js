const authTabs = document.querySelectorAll(".auth-tab");
const loginPanel = document.querySelector("#login-panel");
const registerPanel = document.querySelector("#register-panel");
const recoveryPanel = document.querySelector("#recovery-panel");
const authDescription = document.querySelector("#auth-description");
const confirmPassword = document.querySelector("#confirm-password");
const registerPassword = document.querySelector("#register-password");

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
            ? "Comece a organizar seu studio em um só lugar."
            : "Entre para cuidar de cada detalhe do seu studio.";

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

function validatePasswordMatch() {
    confirmPassword.setCustomValidity(
        confirmPassword.value && confirmPassword.value !== registerPassword.value
            ? "As senhas não coincidem."
            : ""
    );
}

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