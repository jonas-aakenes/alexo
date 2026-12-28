const form = document.getElementById("login-form");
const status = document.getElementById("form-status");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  status.textContent = "Innlogging er ikke aktivert ennå. Kontakt oss på kontakt@alexo.no for tilgang.";
});
