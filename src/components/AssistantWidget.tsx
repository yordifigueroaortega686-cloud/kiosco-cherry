import { useState } from "react";
import { Bot, Mic, MicOff, Plus, Send, Sparkles, X } from "lucide-react";
import { api } from "../api";
import { useVoiceInput } from "../hooks/useVoiceInput";
import {
  formatCurrency,
  type AssistantSuggestedItem,
  type Product,
} from "../shared/types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  items?: AssistantSuggestedItem[];
  source?: "workers-ai" | "catalog-fallback";
}

interface AssistantWidgetProps {
  productsById: Record<string, Product>;
  onAddProduct: (product: Product, quantity?: number) => void;
}

const QUICK_PROMPTS = [
  "Arma un combo dulce bajo S/ 15",
  "Quiero algo salado y una bebida",
  "¿Qué golosinas tienen más stock?",
];

export function AssistantWidget({ productsById, onAddProduct }: AssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "¡Hola! Soy Cherry Bot, tu agente de IA en Cloudflare. Dime o díctame qué se te antoja y te armo el pedido con stock real.",
    },
  ]);

  const { supported: voiceSupported, listening, voiceError, toggleListening } = useVoiceInput(
    (transcript) => setInput(transcript)
  );

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await api.askAssistant(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          items: res.items,
          source: res.source,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text:
            err instanceof Error
              ? err.message
              : "No pude consultar al asistente en este momento.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleAddSuggested(item: AssistantSuggestedItem) {
    const product = productsById[item.product_id];
    if (product) {
      onAddProduct(product, item.quantity);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-lg transition hover:bg-rose-600"
      >
        <Sparkles className="h-4 w-4 text-rose-400" />
        Cherry Bot IA
      </button>
    );
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex h-[500px] w-[min(92vw,380px)] flex-col overflow-hidden rounded-3xl border border-rose-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight">Cherry Bot IA</p>
            <p className="text-[10px] text-rose-200">Cloudflare Workers AI · Stock en vivo</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
          aria-label="Cerrar asistente IA"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto bg-rose-50/30 p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-rose-600 text-white"
                  : "border border-rose-100 bg-white text-slate-800 shadow-2xs"
              }`}
            >
              {msg.text}
            </div>

            {msg.items && msg.items.length > 0 && (
              <div className="mt-2 w-[90%] space-y-1.5">
                {msg.items.map((item) => {
                  const available = Boolean(productsById[item.product_id]);
                  return (
                    <div
                      key={item.product_id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-rose-100 bg-white px-2.5 py-2 text-xs shadow-2xs"
                    >
                      <div className="flex items-center gap-2">
                        <span>{item.emoji}</span>
                        <div>
                          <p className="font-bold text-slate-900">
                            {item.quantity}x {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatCurrency(item.price_cents * item.quantity)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => handleAddSuggested(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                        Agregar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="inline-block rounded-2xl border border-rose-100 bg-white px-3.5 py-2 text-xs text-slate-500">
            Consultando catálogo y Workers AI...
          </div>
        )}
      </div>

      {/* Sugerencias rápidas */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-rose-100 bg-white px-3 py-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendPrompt(q)}
            className="shrink-0 rounded-full border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100"
          >
            {q}
          </button>
        ))}
      </div>

      {voiceError && (
        <p className="bg-red-50 px-3 py-1 text-[11px] text-red-600">{voiceError}</p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="flex items-center gap-1.5 border-t border-rose-100 bg-white p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={listening ? "Escuchando..." : "Pide un combo o pregunta..."}
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500"
        />
        {voiceSupported && (
          <button
            type="button"
            onClick={toggleListening}
            title={listening ? "Detener dictado" : "Dictar con micrófono"}
            className={`rounded-xl p-2 transition ${
              listening
                ? "animate-pulse bg-rose-600 text-white"
                : "border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        <button
          type="submit"
          disabled={sending || input.trim().length < 2}
          className="rounded-xl bg-rose-600 p-2 text-white hover:bg-rose-700 disabled:opacity-50"
          aria-label="Enviar consulta"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
