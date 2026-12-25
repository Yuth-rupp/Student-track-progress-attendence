import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Language, StudentRecord } from '../../types/models';
import { t } from '../../i18n/translations';
import { BottomSheet } from '../ui/BottomSheet';

interface StudentFormSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  editingStudent: StudentRecord | null;
  onSave: (data: {
    id?: string;
    name: string;
    nickname: string;
    studentCode: string;
    contact: string;
  }) => void;
}

export const StudentFormSheet: React.FC<StudentFormSheetProps> = ({
  open,
  onClose,
  lang,
  editingStudent,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingStudent) {
      setName(editingStudent.name);
      setNickname(editingStudent.nickname);
      setStudentCode(editingStudent.studentCode);
      setContact(editingStudent.contact);
    } else {
      setName('');
      setNickname('');
      setStudentCode('');
      setContact('');
    }
    setError('');
  }, [open, editingStudent]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim().slice(0, 160);
    if (!trimmed) {
      setError(t(lang, 'studentNameRequired'));
      return;
    }
    onSave({
      id: editingStudent?.id,
      name: trimmed,
      nickname: nickname.trim().slice(0, 60),
      studentCode: studentCode.trim().slice(0, 40),
      contact: contact.trim().slice(0, 120),
    });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingStudent ? t(lang, 'editStudent') : t(lang, 'addStudent')}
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
            type="submit"
            form="student-form"
            className="btn-base btn-primary min-h-[48px] px-4"
          >
            {t(lang, 'save')}
          </button>
        </div>
      }
    >
      <form id="student-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 px-4 py-3 rounded-[var(--rc-radius-lg)] bg-[var(--rc-absent-soft)] border border-[var(--rc-absent)]/35 text-[var(--rc-absent-ink)] font-semibold text-sm leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="student-name" className="block text-sm font-bold text-ink">
            {t(lang, 'studentName')}
          </label>
          <input
            id="student-name"
            type="text"
            maxLength={160}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            placeholder={t(lang, 'studentNamePlaceholder')}
            className="input-base input-surface-2"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="student-nickname" className="block text-sm font-bold text-ink">
              {t(lang, 'nickname')}
            </label>
            <input
              id="student-nickname"
              type="text"
              maxLength={60}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t(lang, 'nicknamePlaceholder')}
              className="input-base input-surface-2"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="student-code" className="block text-sm font-bold text-ink">
              {t(lang, 'studentCode')}
            </label>
            <input
              id="student-code"
              type="text"
              maxLength={40}
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder={t(lang, 'studentCodePlaceholder')}
              className="input-base input-surface-2 tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="student-contact" className="block text-sm font-bold text-ink">
            {t(lang, 'contact')}
          </label>
          <input
            id="student-contact"
            type="tel"
            maxLength={120}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={t(lang, 'contactPlaceholder')}
            className="input-base input-surface-2 tabular-nums"
          />
        </div>
      </form>
    </BottomSheet>
  );
};
