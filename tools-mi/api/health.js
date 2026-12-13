export default function handler(_req, res) {
  return res.status(200).json({ success: true, service: "tools-mi-api", status: "ok" });
}
