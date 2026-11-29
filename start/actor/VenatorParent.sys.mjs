// Côté navigateur : lit/écrit start/widgets.json (partagé entre mode normal, proxy et Tor).
export class VenatorParent extends JSWindowActorParent {
  static file;
  async receiveMessage(m) {
    const f = VenatorParent.file;
    if (m.name === "load") {
      try { return await IOUtils.readUTF8(f); } catch { return ""; }
    }
    if (m.name === "save") {
      JSON.parse(m.data); // refuse le contenu invalide
      await IOUtils.writeUTF8(f, m.data, { tmpPath: f + ".tmp" });
    }
  }
}
