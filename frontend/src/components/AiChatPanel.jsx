import React, { useEffect, useState } from 'react';
import { Send, Bot, ShieldCheck, Loader2 } from 'lucide-react';
import { apiFetch } from '../api/client';

const QUICK_PROMPTS = [
  'When do my strongest Rajayogas activate?',
  'Analyze my current Dasha and Sade Sati / Gochara impact.',
  'When are my best career promotion or job change windows?',
  'What does my D9 chart say about marriage timing and partner traits?',
];

export default function AiChatPanel({ profileId }) {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!profileId) return;
    apiFetch(`/ai/chat/${profileId}`)
      .then((res) => setMessages(res.messages || []))
      .catch(() => {});
  }, [profileId]);

  async function sendQuestion(text) {
    const q = (text || question).trim();
    if (!q || !profileId) return;
    setQuestion('');
    setLoading(true);
    try {
      const res = await apiFetch(`/ai/chat/${profileId}`, {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      setMessages(res.messages || []);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Bot className="w-5 h-5 text-amber-400" /> Context-Aware AI Astrologer
          </h3>
          <p className="text-xs text-slate-400">
            Strictly grounded in your MongoDB D1/D9/D10, Shadbala, Yogas &amp; Dasha JSON — zero planetary hallucination
          </p>
        </div>
        <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" /> Anti-Hallucination Mode
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => sendQuestion(qp)}
            disabled={loading}
            className="text-xs px-3 py-1.5 rounded-xl bg-cosmos-900 border border-slate-700 hover:border-amber-400/50 text-slate-300 transition"
          >
            {qp}
          </button>
        ))}
      </div>

      <div className="glass-card p-4 h-[380px] overflow-y-auto space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center max-w-md mx-auto">
            Ask any life question about your Career, Marriage, Yogas, Dasha periods, or Gochara transits. Every reply cites your computed chart JSON.
          </div>
        ) : (
          messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-amber-500 text-cosmos-950 font-medium'
                    : 'bg-cosmos-950 border border-slate-800 text-slate-200'
                }`}
              >
                {m.content}
                {m.role === 'assistant' && m.groundedFactsUsed?.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-800 text-[10px] text-emerald-300/80">
                    Grounded in: {m.groundedFactsUsed.join(' • ')} ({m.provider})
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about a specific Yoga, Dasha window, marriage, or career move..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-cosmos-900 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-cosmos-950 font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Ask
        </button>
      </form>
    </div>
  );
}
