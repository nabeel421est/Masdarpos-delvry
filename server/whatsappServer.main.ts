import { localWhatsApp } from "./localWhatsAppService";
import { createWhatsAppServer } from "./whatsappServer";

const port = Number(process.env.PORT) || 8085;
createWhatsAppServer(process.env.WHATSAPP_SERVICE_API_KEY || "").listen(port, "127.0.0.1", () => {
  console.log(`WhatsApp service on 127.0.0.1:${port}`);
  localWhatsApp.start().catch(error => console.error("WhatsApp start failed", error));
});
