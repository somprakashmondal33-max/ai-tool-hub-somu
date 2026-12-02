import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Gift,
  Loader2,
  Sparkles,
  Star,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import { AITool, HistoryItem, PublicUser } from '../types';
import { MarkdownOutput } from './MarkdownOutput';
import { ToolIconBadge } from './RobotMascot';

export const ToolWorkspace: React.FC<{
  tool: AITool;
  isFavorite: boolean;
  initialPrompt?: string;
  initialOutput?: string;
  user: PublicUser;
  onBack: () => void;
  onToggleFavorite: (toolId: string) => void;
  onResultSuccess: (
    user: PublicUser,
    historyItem: HistoryItem,
    shouldShowInterstitial: boolean,
  ) => void;
  onRequireCredits: () => void;
  onWatchRewardedAd: () => void;
}> = ({
  tool,
  isFavorite,
  initialPrompt = '',
  initialOutput = '',
  user,
  onBack,
  onToggleFavorite,
  onResultSuccess,
  onRequireCredits,
  onWatchRewardedAd,
}) => {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [output, setOutput] = useState(initialOutput);
  const [options, setOptions] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {};
    tool.options?.forEach((opt) => {
      defaults[opt.key] = opt.defaultValue;
    });
    return defaults;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPrompt(initialPrompt);
    setOutput(initialOutput);
    setError(null);
    setQuotaReached(false);
    const defaults: Record<string, string> = {};
    tool.options?.forEach((opt) => {
      defaults[opt.key] = opt.defaultValue;
    });
    setOptions(defaults);
  }, [tool.id, initialPrompt, initialOutput]);

  const handleRun = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    setQuotaReached(false);
    try {
      const res = await api.runTool(tool.id, prompt, options);
      setOutput(res.output);
      onResultSuccess(res.user, res.historyItem, res.shouldShowInterstitial);
    } catch (err) {
      const eObj = err as Error & { status?: number; code?: string };
      setError(eObj.message || 'Generation failed.');
      if (eObj.status === 402 || eObj.code === 'QUOTA_EXCEEDED') {
        setQuotaReached(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121629] text-slate-700 dark:text-slate-200 hover:border-violet-500/50 transition-colors"
            aria-label="Back to tools"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <ToolIconBadge iconName={tool.iconName} accentColor={tool.accentColor} size="md" />
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">{tool.title}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tool.category} · {tool.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {user.plan === 'pro'
              ? 'Unlimited credits'
              : `${user.remainingToday} credits left today`}
          </span>
          <button
            type="button"
            onClick={() => onToggleFavorite(tool.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              isFavorite
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121629] text-slate-600 dark:text-slate-300 hover:border-slate-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
            {isFavorite ? 'Favorited' : 'Favorite'}
          </button>
        </div>
      </div>

      {/* Input Card */}
      <form
        onSubmit={handleRun}
        className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#111528] p-5 space-y-4"
      >
        {tool.options && tool.options.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {tool.options.map((opt) => (
              <div key={opt.key}>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {opt.label}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {opt.choices.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, [opt.key]: choice }))}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        options[opt.key] === choice
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Your Prompt / Input
            </label>
            <button
              type="button"
              onClick={() => setPrompt(tool.samplePrompt)}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Try sample prompt
            </button>
          </div>
          <textarea
            rows={5}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={tool.placeholder}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] p-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 space-y-2.5">
            <p className="text-xs font-medium text-red-500 dark:text-red-400">{error}</p>
            {quotaReached && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onWatchRewardedAd}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Watch 5s Ad (+3 Credits)
                </button>
                <button
                  type="button"
                  onClick={onRequireCredits}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Remove Ads &amp; Upgrade
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-400">
            {user.adsRemoved ? 'Ad-Free Priority Generation' : 'Free Tier · Ad-Supported'}
          </span>
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 transition-all"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                Generate Result
              </>
            )}
          </button>
        </div>
      </form>

      {/* Output Card */}
      {(output || loading) && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#111528] p-5">
          <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">AI Output</h2>
            {output && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Output
                  </>
                )}
              </button>
            )}
          </div>

          {loading ? (
            <div className="space-y-3 py-4">
              <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
          ) : (
            <MarkdownOutput content={output} isSvgVisual={tool.isSvgVisual} />
          )}
        </div>
      )}
    </div>
  );
};
