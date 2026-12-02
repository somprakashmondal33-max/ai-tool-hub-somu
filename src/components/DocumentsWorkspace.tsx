import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileUp, Loader2, Sparkles } from 'lucide-react';
import { api } from '../api';
import { auth } from '../firebase';
import {
  loadDocumentsFromFirestore,
  saveDocumentToFirestore,
  saveHistoryToFirestore,
  updateUserUsageInFirestore,
} from '../services/firestoreSync';
import { DocumentRecord, HistoryItem, PublicUser } from '../types';
import { MarkdownOutput } from './MarkdownOutput';

export const DocumentsWorkspace: React.FC<{
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onHistoryAdded?: (item: HistoryItem) => void;
  onRequireUpgrade: () => void;
}> = ({ user, onUserUpdated, onHistoryAdded, onRequireUpgrade }) => {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    base64: string;
  } | null>(null);
  const [question, setQuestion] = useState(
    'Summarize the main points, action items, and important dates from this PDF.',
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeDoc, setActiveDoc] = useState<DocumentRecord | null>(null);

  useEffect(() => {
    const fbUser = auth.currentUser;
    if (fbUser && fbUser.uid === user.id) {
      loadDocumentsFromFirestore(fbUser.uid)
        .then((items) => {
          setDocs(items);
          setActiveDoc(items[0] ?? null);
        })
        .catch(() => {});
      return;
    }
    api
      .getDocuments()
      .then((res) => {
        setDocs(res.documents);
        setActiveDoc(res.documents[0] ?? null);
      })
      .catch(() => {});
  }, [user.id]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setError('Please select a valid PDF file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('PDF file size must be under 10 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile({
        name: file.name,
        size: file.size,
        base64: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || analyzing) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeDocument({
        fileName: selectedFile.name,
        fileSizeBytes: selectedFile.size,
        base64Data: selectedFile.base64,
        question,
      });
      setDocs((prev) => [res.document, ...prev]);
      setActiveDoc(res.document);
      onUserUpdated(res.user);

      const fbUser = auth.currentUser;
      if (fbUser && fbUser.uid === res.user.id) {
        await Promise.all([
          saveDocumentToFirestore(fbUser.uid, res.document),
          updateUserUsageInFirestore(fbUser.uid, res.user.dailyUsed, res.user.bonusCredits),
          saveHistoryToFirestore(fbUser.uid, {
            userId: fbUser.uid,
            toolId: 'ai-pdf-docs',
            toolTitle: 'Documents (PDF)',
            prompt: `${res.document.fileName}: ${res.document.question}`.slice(0, 180),
            output: res.document.analysis,
          }).then((h) => onHistoryAdded?.(h)),
        ]).catch(() => {});
      }
    } catch (err) {
      const eObj = err as Error & { status?: number };
      setError(eObj.message || 'Could not analyze PDF.');
      if (eObj.status === 402) {
        onRequireUpgrade();
      }
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Documents (PDF) Analyzer</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Upload any PDF contract, study chapter, invoice, or report and extract instant AI answers.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5 space-y-4"
      >
        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1E] p-6 cursor-pointer hover:border-violet-500/60 transition-colors">
          <FileUp className="w-7 h-7 text-violet-500 mb-2" />
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {selectedFile ? selectedFile.name : 'Click to upload a PDF document (max 10 MB)'}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {selectedFile
              ? `${(selectedFile.size / 1024).toFixed(1)} KB ready`
              : 'Supports text & scanned PDFs'}
          </span>
          <input type="file" accept="application/pdf" onChange={handleFileChange} className="hidden" />
        </label>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            What would you like to extract or ask?
          </label>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              'Summarize key points in bullet points',
              'Extract all dates, amounts, and obligations',
              'Translate a short summary into Bengali',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setQuestion(preset)}
                className="rounded-lg bg-slate-100 dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-xs text-red-500">{error}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!selectedFile || analyzing}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 transition-colors"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing PDF...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Analyze PDF
              </>
            )}
          </button>
        </div>
      </form>

      {/* Results & Saved Docs */}
      {activeDoc ? (
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-3 space-y-1.5">
            <p className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Analyzed Documents
            </p>
            {docs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setActiveDoc(doc)}
                className={`w-full text-left rounded-xl p-2.5 text-xs transition-colors flex items-center gap-2 ${
                  activeDoc.id === doc.id
                    ? 'bg-violet-600/15 text-violet-600 dark:text-violet-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">{doc.fileName}</span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5">
            <div className="pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{activeDoc.fileName}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Prompt: {activeDoc.question}
              </p>
            </div>
            <MarkdownOutput content={activeDoc.analysis} />
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No PDFs analyzed yet. Upload a PDF above to extract insights.
        </div>
      )}
    </div>
  );
};
