// The phone app's assistant chat (lib/coach.ts): the conversation, a message, the Confirmar or
// Recusar on a change to the plan, a retry and a new conversation. Always the session user's own chat.
import { _ } from "@ddcore/sdk";
import { traineeMethod } from "../lib/owned";
import { chatDoc, saveChat, chatView, enqueueTurn, appendUser, pendingResult, coachEnabled, coachLimits } from "../lib/coach";

const me = () => ddcore.session.user;
const MAX_TEXT = 4000;

/** A turn that has been Working for too long died with its job (a worker restart, a timeout). */
function settle(doc: any) {
  if (doc.status !== "Working" || !doc.turn_started) return;
  // Both are the site's wall clock, so read both the same way.
  const wall = (v: string) => Date.parse(String(v).replace(" ", "T").slice(0, 19) + "Z");
  const elapsed = wall(ddcore.utils.now()) - wall(doc.turn_started);
  if (Number.isFinite(elapsed) && elapsed > coachLimits.staleMinutes * 60 * 1000) {
    doc.status = "Failed";
    doc.error = "A resposta demorou demais e foi interrompida. Tente de novo.";
    saveChat(doc);
  }
}

function startTurn(doc: any) {
  doc.status = "Working";
  doc.error = null;
  doc.turn_started = ddcore.utils.now();
  saveChat(doc);
  enqueueTurn(doc.user);
}

function requireEnabled() {
  if (!coachEnabled()) ddcore.throw(_("The assistant is not set up on this server"), { type: "ValidationError" });
}

function requireNotWorking(doc: any) {
  if (doc.status === "Working") ddcore.throw(_("The assistant is still answering"), { type: "ValidationError" });
}

export const state = traineeMethod(() => {
  const doc = chatDoc(me());
  if (doc.id) settle(doc);
  return chatView(doc);
});

export const send = traineeMethod((args: any) => {
  requireEnabled();
  const text = String(args.text ?? "").trim();
  if (!text) ddcore.throw(_("Write a message"), { type: "ValidationError" });
  if (text.length > MAX_TEXT) ddcore.throw(_("The message is too long"), { type: "ValidationError" });
  const doc = chatDoc(me());
  if (doc.id) settle(doc);
  requireNotWorking(doc);
  const messages: any[] = Array.isArray(doc.messages) ? doc.messages : [];
  if (JSON.stringify(messages).length > coachLimits.maxHistoryChars) {
    ddcore.throw(_("This conversation is too long: start a new one"), { type: "ValidationError" });
  }
  const blocks: any[] = [];
  if (doc.status === "Waiting" && doc.pending) {
    // A message instead of Confirmar or Recusar declines the change, and says why.
    blocks.push(...(doc.pending.results || []), pendingResult(doc.user, doc.pending, false));
    doc.pending = null;
  }
  blocks.push({ type: "text", text });
  appendUser(messages, blocks);
  doc.messages = messages;
  startTurn(doc);
  return chatView(doc);
});

export const confirm = traineeMethod((args: any) => {
  requireEnabled();
  const doc = chatDoc(me());
  if (doc.status !== "Waiting" || !doc.pending) ddcore.throw(_("There is no change waiting"), { type: "ValidationError" });
  if (args.id && args.id !== doc.pending.id) ddcore.throw(_("This change is no longer waiting"), { type: "ValidationError" });
  const pending = doc.pending;
  const result = pendingResult(doc.user, pending, !!args.approve);
  const messages: any[] = Array.isArray(doc.messages) ? doc.messages : [];
  appendUser(messages, [...(pending.results || []), result]);
  doc.messages = messages;
  doc.pending = null;
  startTurn(doc);
  return chatView(doc);
});

export const retry = traineeMethod(() => {
  requireEnabled();
  const doc = chatDoc(me());
  if (doc.status !== "Failed") ddcore.throw(_("There is nothing to retry"), { type: "ValidationError" });
  const messages: any[] = Array.isArray(doc.messages) ? doc.messages : [];
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    ddcore.throw(_("There is nothing to retry"), { type: "ValidationError" });
  }
  startTurn(doc);
  return chatView(doc);
});

export const clear = traineeMethod(() => {
  const doc = chatDoc(me());
  requireNotWorking(doc);
  if (doc.id) {
    doc.messages = [];
    doc.pending = null;
    doc.status = "Idle";
    doc.error = null;
    saveChat(doc);
  }
  return chatView(doc);
});
