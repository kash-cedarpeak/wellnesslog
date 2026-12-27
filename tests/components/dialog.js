import { beforeAll } from "vitest";

// jsdom doesn't implement the browser's dialog methods.
beforeAll(() => {
  const dialog = HTMLDialogElement.prototype;
  dialog.showModal ??= function () {
    this.open = true;
  };
  dialog.close ??= function () {
    this.open = false;
  };
});
