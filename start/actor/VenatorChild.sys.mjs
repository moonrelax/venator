// Côté page : relaie les événements de start/index.html vers le processus parent.
export class VenatorChild extends JSWindowActorChild {
  async handleEvent(ev) {
    const win = this.contentWindow;
    if (ev.type === "venator-save") {
      this.sendAsyncMessage("save", String(ev.detail ?? ""));
    } else if (ev.type === "venator-load") {
      const txt = await this.sendQuery("load");
      win.dispatchEvent(new win.CustomEvent("venator-data", { detail: txt ?? "" }));
    }
  }
}
