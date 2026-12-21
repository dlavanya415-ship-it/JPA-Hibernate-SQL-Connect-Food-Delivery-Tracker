import { useEffect, useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { ProjectFileContent, ProjectFileMeta } from '../types';

export function ProjectFilesPanel() {
  const [files, setFiles] = useState<ProjectFileMeta[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [fileContent, setFileContent] = useState<ProjectFileContent | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/project/files')
      .then((r) => r.json())
      .then((data: { files: ProjectFileMeta[] }) => {
        setFiles(data.files);
        const preferred =
          data.files.find((f) => f.path.endsWith('DeliveryOrderEntity.java')) ?? data.files[0];
        if (preferred) setSelectedPath(preferred.path);
      })
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    setLoadingFile(true);
    setCopied(false);
    fetch(`/api/project/file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ProjectFileContent | null) => setFileContent(data))
      .finally(() => setLoadingFile(false));
  }, [selectedPath]);

  const handleCopy = async () => {
    if (!fileContent) return;
    await navigator.clipboard.writeText(fileContent.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSingle = () => {
    if (!fileContent) return;
    const blob = new Blob([fileContent.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileContent.path.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const grouped = files.reduce<Record<string, ProjectFileMeta[]>>((acc, file) => {
    if (!acc[file.category]) acc[file.category] = [];
    acc[file.category].push(file);
    return acc;
  }, {});

  const lines = fileContent ? fileContent.content.split('\n') : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Java 21 &amp; Spring Boot Project Files</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse all {files.length} generated source, configuration, JUnit 5 test, CI, and script files stored in this repository.
          </p>
        </div>
        <a
          href="/api/project/download"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download ZIP
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* File tree sidebar */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden max-h-[680px] overflow-y-auto">
          {loadingList ? (
            <div className="p-6 text-sm text-slate-500">Loading repository files...</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {Object.entries(grouped).map(([category, groupFiles]) => (
                <div key={category}>
                  <div className="px-4 py-2 bg-slate-50 text-xs font-semibold text-slate-600">
                    {category}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {groupFiles.map((f) => {
                      const active = f.path === selectedPath;
                      const shortName = f.path.split('/').pop() ?? f.path;
                      return (
                        <button
                          key={f.path}
                          type="button"
                          onClick={() => setSelectedPath(f.path)}
                          className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                            active ? 'bg-blue-50/70 text-blue-800' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-medium truncate">{shortName}</span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                              {f.lineCount}L
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 truncate">{f.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Code viewer */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-mono font-medium text-slate-900 truncate">
                {fileContent?.path ?? selectedPath}
              </div>
              {fileContent && (
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {fileContent.lineCount} lines · {(fileContent.sizeBytes / 1024).toFixed(1)} KB · {fileContent.language}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!fileContent}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                disabled={!fileContent}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Save file
              </button>
            </div>
          </div>

          {loadingFile ? (
            <div className="p-10 text-sm text-slate-500 text-center">Loading file content...</div>
          ) : fileContent ? (
            <div className="bg-slate-950 text-slate-100 overflow-auto max-h-[620px]">
              <table className="w-full text-xs font-mono leading-5 border-collapse">
                <tbody>
                  {lines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-slate-900/70">
                      <td className="select-none text-right pr-4 pl-3 py-0 text-slate-500 w-12 align-top">
                        {idx + 1}
                      </td>
                      <td className="pr-4 whitespace-pre">{line}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-10 text-sm text-slate-500 text-center">Select a file from the left tree.</div>
          )}
        </div>
      </div>
    </div>
  );
}
