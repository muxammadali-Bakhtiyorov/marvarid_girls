import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, MessageCircle, Send, Sparkles, Wrench, X } from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type { Product } from '../types/store';
import { askStoreAiApi, type AskAiHistoryItem } from '../utils/api';

interface AssistantDrawerProps {
  lang: Language;
  isOpen: boolean;
  apiBaseUrl: string | null;
  products: Product[];
  contextProduct: Product | null;
  onClearContextProduct: () => void;
  onClose: () => void;
}

const BOT_USERNAME =
  (import.meta.env.VITE_TELEGRAM_BOT_USERNAME ?? 'marvarid_gurlsbot')
    .toString()
    .trim()
    .replace(/^@/, '') || 'marvarid_gurlsbot';

export function AssistantDrawer({
  lang,
  isOpen,
  apiBaseUrl,
  products,
  contextProduct,
  onClearContextProduct,
  onClose,
}: AssistantDrawerProps) {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'product' | 'troubleshoot'>(
    contextProduct ? 'product' : 'troubleshoot',
  );
  const [messages, setMessages] = useState<AskAiHistoryItem[]>([
    { role: 'assistant', text: t.assistant.welcomeMessage },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (contextProduct) {
      setMode('product');
    }
  }, [contextProduct]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'assistant') {
        return [{ role: 'assistant', text: t.assistant.welcomeMessage }];
      }
      return prev;
    });
  }, [lang, t.assistant.welcomeMessage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, isOpen]);

  if (!isOpen) return null;

  const localizedContextTitle = contextProduct
    ? getLocalizedProductText(contextProduct.id, lang, {
        title: contextProduct.title,
        description: contextProduct.description,
        fabric: contextProduct.fabric,
        care: contextProduct.care,
      }).title
    : null;

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isSending) return;

    const historySnapshot = messages.slice(-6);
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setIsSending(true);

    try {
      const targetBase = apiBaseUrl ?? '';
      const compactCatalog = products
        .filter((p) => p.status === 'published')
        .slice(0, 30)
        .map((p) => ({
          id: p.id,
          title: p.title,
          category: p.category,
          priceUzs: p.priceUzs,
          ageSizes: p.ageSizes,
        }));

      const answer = await askStoreAiApi(targetBase, {
        question: trimmed,
        lang,
        product: contextProduct,
        history: historySnapshot,
        catalog: compactCatalog,
      });

      setMessages((prev) => [...prev, { role: 'assistant', text: answer }]);
    } catch (err) {
      const fallback =
        err instanceof Error && err.message
          ? `${t.assistant.unavailableError} (${err.message})`
          : t.assistant.unavailableError;
      setMessages((prev) => [...prev, { role: 'assistant', text: fallback }]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const quickQuestions =
    mode === 'product'
      ? t.assistant.quickQuestionsProduct
      : t.assistant.quickQuestionsTroubleshoot;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.assistant.title}
    >
      <div className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs mg-backdrop-enter" onClick={onClose} />

      <div className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl mg-drawer-enter">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950 truncate">
                {t.assistant.title}
              </h2>
            </div>
            <p className="text-xs text-zinc-500 leading-snug">{t.assistant.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.sizeGuide.close}
            className="w-11 h-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch & Optional Product Context */}
        <div className="px-4 sm:px-6 py-3 border-b border-zinc-100 bg-zinc-50/70 space-y-2.5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('product')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'product'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="truncate">{t.assistant.modeProduct}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('troubleshoot')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'troubleshoot'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="truncate">{t.assistant.modeTroubleshoot}</span>
            </button>
          </div>

          {localizedContextTitle && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200/70 text-xs">
              <span className="font-medium text-rose-900 truncate">
                {t.assistant.productContextLabel(localizedContextTitle)}
              </span>
              <button
                type="button"
                onClick={onClearContextProduct}
                className="text-[11px] font-semibold text-rose-700 hover:underline shrink-0 cursor-pointer"
              >
                {t.assistant.clearContext}
              </button>
            </div>
          )}
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          {messages.map((msg, idx) => (
            <div
              key={`ai-msg-${idx}`}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-900 border border-zinc-200/70'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {isSending && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-3.5 py-2.5 text-xs text-zinc-500 bg-zinc-50 border border-zinc-200">
                {t.assistant.thinking}
              </div>
            </div>
          )}

          {/* Quick Starters */}
          <div className="pt-2 space-y-1.5">
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isSending}
                onClick={() => void sendQuestion(q)}
                className="w-full text-left px-3 py-2 rounded-xl border border-zinc-200 hover:border-rose-300 hover:bg-rose-50/40 text-xs text-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <div ref={bottomRef} />
        </div>

        {/* Input & Telegram Bot Link */}
        <div className="border-t border-zinc-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5 bg-white">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.assistant.placeholder}
              className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl border border-zinc-200 text-base sm:text-sm focus:border-zinc-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || input.trim() === ''}
              aria-label={t.assistant.sendBtn}
              className="w-11 h-11 sm:w-auto sm:px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {BOT_USERNAME !== '' && (
            <a
              href={`https://t.me/${BOT_USERNAME}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 rounded-xl border border-zinc-200 hover:border-zinc-900 text-xs font-semibold text-zinc-700 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>{t.assistant.openTelegramBot}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
