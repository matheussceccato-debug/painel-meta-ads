// Trava de leitura do painel. Underscore no nome: a Vercel não vira rota.
// Toda função que devolve dado (anúncios, cadastros, pré-análise) chama
// autorizado() antes de tudo. A chave vive só na env FUNIL_CHAVE da Vercel
// e no .env local; o navegador manda no header x-chave.
import { timingSafeEqual } from "crypto";

export function autorizado(req, res) {
  const chave = Buffer.from(process.env.FUNIL_CHAVE || "");
  const veio = Buffer.from(String(req.headers["x-chave"] || ""));
  const ok = chave.length >= 8 && chave.length === veio.length && timingSafeEqual(chave, veio);
  if (!ok) res.status(401).json({ erro: "Chave inválida.", error: "Chave inválida." });
  return ok;
}
