// Forms with data-busy-label show that label on their submit button while the request runs
// (e.g. "Writing…" while the AI writes a mini reading), and the button cannot be pressed twice.
document.querySelectorAll<HTMLFormElement>("form[data-busy-label]").forEach((form) => {
  form.addEventListener("submit", (event) => {
    const label = form.dataset.busyLabel;
    if (!label) return;
    const button = (event as SubmitEvent).submitter ?? form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!(button instanceof HTMLButtonElement) || button.disabled) return;
    button.textContent = label;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  });
});
