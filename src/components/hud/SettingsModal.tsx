import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  currentKey: string;
  onSaveKey: (key: string) => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  currentKey,
  onSaveKey,
  onClose,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState<string>(currentKey);
  const [showKey, setShowKey] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(currentKey);
    }
  }, [isOpen, currentKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveKey(draftKey);
    onClose();
  };

  const handleClearKey = () => {
    setDraftKey('');
    onSaveKey('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-cyan-500/30 bg-[#070b14]/95 p-5 shadow-[0_0_40px_rgba(0,240,255,0.2)] backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-cyan-400" />
            <h2
              id="settings-modal-title"
              className="text-sm font-bold tracking-wide text-slate-100"
            >
              Classifier &amp; Gemini API Settings
            </h2>
          </div>

          <button
            type="button"
            data-testid="settings-modal-close"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg border border-slate-700/70 bg-slate-900/70 p-1 text-slate-400 transition hover:border-cyan-400/50 hover:text-cyan-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/20 p-3 text-xs leading-relaxed text-slate-300">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-cyan-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Offline-First Local Classifier Active
            </div>
            The built-in neuroscience keyword &amp; cognitive-domain engine maps
            activities completely offline. Adding an optional Google Gemini API
            key enhances custom natural-language tasks and falls back cleanly to
            the local classifier if offline or invalid.
          </div>

          <div>
            <label
              htmlFor="gemini-key-input"
              className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Optional Gemini API Key
            </label>
            <div className="relative flex items-center">
              <input
                id="gemini-key-input"
                data-testid="gemini-key-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                className="w-full rounded-xl border border-slate-700/80 bg-[#04070f] py-2 pl-3 pr-10 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-cyan-400/70"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2.5 text-slate-400 transition hover:text-cyan-300"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Stored locally in your browser&apos;s{' '}
              <code className="text-slate-400">localStorage</code> only.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              data-testid="gemini-key-clear"
              onClick={handleClearKey}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Key
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="gemini-key-save"
                className="rounded-xl border border-cyan-400/50 bg-cyan-500/25 px-4 py-2 text-xs font-semibold text-cyan-100 shadow-[0_0_16px_rgba(0,240,255,0.2)] transition hover:bg-cyan-500/35"
              >
                Save Key
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
