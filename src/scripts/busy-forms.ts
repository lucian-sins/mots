// Forms with data-busy-label show that label on their submit button while the request runs
// (e.g. "Writing…" while the AI writes a mini reading), and the button cannot be pressed twice.
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.dataset.busyLabel) return;
  const button = event.submitter ?? form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!(button instanceof HTMLButtonElement) || button.disabled) return;
  button.textContent = form.dataset.busyLabel;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
});
