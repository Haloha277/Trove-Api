import { setPublicReadHeaders } from "../lib/http.js";

export default function handler(req, res) {
  if (setPublicReadHeaders(req, res)) return;
  return res.status(200).json({ success: true, service: "tools-mi-api", status: "ok" });
}
