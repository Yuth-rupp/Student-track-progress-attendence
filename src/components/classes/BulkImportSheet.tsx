import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Language, StudentRecord } from '../../types/models';
import { t } from '../../i18n/translations';
import { BottomSheet } from '../ui/BottomSheet';

const MAX_BULK_IMPORT = 200;

interface BulkImportSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  existingStudents: StudentRecord[];
  onImport: (names: string[]) => void;
}

interface PreviewRow {
  line: string;
  duplicateReason: 'existing' | 'in_list' | null;
}

export const BulkImportSheet: React.FC<BulkImportSheetProps> = ({
  open,
  onClose,
  lang,
  existingStudents,
  onImport,
}) => {
  const [rawText, setRawText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  useEffect(() => {
    if (!open) return;
    setRawText('');
    setSkipDuplicates(true);
  }, [open]);

  const { preview, wasTrimmed } = useMemo<{ preview: PreviewRow[]; wasTrimmed: boolean }>(() => {
    const existingNorm = new Set(
      existingStudents.map((s) => s.name.trim().toLowerCase().replace(/\s+/g, ' ')),
    );
    const seenInPaste = new Set<string>();

    const allLines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/\s+/g, ' ').slice(0, 160))
      .filter(Boolean);

    const trimmed = allLines.length > MAX_BULK_IMPORT;
    const lines = trimmed ? allLines.slice(0, MAX_BULK_IMPORT) : allLines;

    const rows: PreviewRow[] = lines.map((line) => {
      const norm = line.toLowerCase();
      if (existingNorm.has(norm)) {
        return { line, duplicateReason: 'existing' };
      }
      if (seenInPaste.has(norm)) {
        return { line, duplicateReason: 'in_list' };
      }
      seenInPaste.add(norm);
      return { line, duplicateReason: null };
    });

    return { preview: rows, wasTrimmed: trimmed };
  }, [rawText, existingStudents]);

  const namesToImport = useMemo(
    () =>
      preview
        .filter((row) => !skipDuplicates || row.duplicateReason === null)
        .map((row) => row.line),
    [preview, skipDuplicates],
  );

  const duplicateCount = preview.filter((p) => p.duplicateReason !== null).length;

  const handleConfirm = () => {
    if (namesToImport.length === 0) return;
    onImport(namesToImport.slice(0, MAX_BULK_IMPORT));
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t(lang, 'bulkImportTitle')}
      subtitle={t(lang, 'bulkImportHint')}
      closeLabel={t(lang, 'close')}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-secondary min-h-[48px] px-4"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="button"
            disabled={namesToImport.length === 0}
            onClick={handleConfirm}
            className="btn-base btn-primary min-h-[48px] px-4"
          >
            {t(lang, 'bulkImportButton', { count: namesToImport.length })}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <textarea
          rows={6}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={t(lang, 'bulkImportPlaceholder')}
          className="input-base input-surface-2 resize-y"
        />

        {wasTrimmed && (
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/35 text-[var(--rc-late-ink)] text-xs font-bold leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t(lang, 'bulkLimitWarning')}</span>
          </div>
        )}

        {duplicateCount > 0 && (
          <label className="flex items-center justify-between gap-3 px-3.5 py-3 min-h-[48px] rounded-[var(--rc-radius-lg)] bg-[var(--rc-late-soft)] border border-[var(--rc-late)]/35 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-bold text-[var(--rc-late-ink)] leading-snug">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t(lang, 'bulkSkipDuplicates')} ({duplicateCount})
              </span>
            </span>
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              className="w-5 h-5 accent-primary rounded shrink-0"
            />
          </label>
        )}

        <div className="space-y-2">
          <h3 className="font-display text-sm font-bold text-ink tabular-nums leading-snug">
            {t(lang, 'bulkPreviewTitle', { count: preview.length })}
          </h3>

          {preview.length === 0 ? (
            <p className="text-[15px] text-muted leading-relaxed">{t(lang, 'bulkNoValidNames')}</p>
          ) : (
            <div className="max-h-56 overflow-y-auto rounded-[var(--rc-radius-lg)] bg-surface-2 border border-border divide-y divide-border">
              {preview.map((row, idx) => {
                const isDup = row.duplicateReason !== null;
                const willSkip = isDup && skipDuplicates;
                return (
                  <div
                    key={`${row.line}-${idx}`}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm ${
                      willSkip ? 'opacity-50' : ''
                    }`}
                  >
                    <span className="truncate font-semibold text-ink">{row.line}</span>
                    {isDup ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--rc-late-ink)] whitespace-nowrap shrink-0">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {row.duplicateReason === 'existing'
                            ? t(lang, 'bulkDuplicateExisting')
                            : t(lang, 'bulkDuplicateInList')}
                        </span>
                      </span>
                    ) : (
                      <CheckCircle2
                        className="w-4 h-4 text-[var(--rc-present-ink)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
};
