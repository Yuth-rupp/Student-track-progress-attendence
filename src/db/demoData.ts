import {
  AppSettings,
  AttendanceRecord,
  AttendanceStatus,
  ClassRecord,
  PermissionRecord,
  SessionRecord,
  StudentRecord,
} from '../types/models';
import { addDays, getDayOfWeek, getLocalDateStr, getLocalTimestamp } from '../utils/date';
import { makeAttendanceId, makeSessionId } from '../utils/attendance';

export const DEFAULT_FOLLOW_UP_EN =
  'Hello! This is a gentle update regarding {studentName} ({className}). This month there have been {absences} absence(s) and {lates} late arrival(s). Please let us know if everything is okay or if we can help.';

export const DEFAULT_FOLLOW_UP_KH =
  'ជម្រាបសួរ! នេះជាការជូនដំណឹងអំពីវត្តមានរបស់សិស្ស {studentName} ({className})។ ក្នុងខែនេះមានអវត្តមាន {absences} ដង និងមកយឺត {lates} ដង។ សូមជួយទាក់ទងមកគ្រូបង្រៀនប្រសិនបើមានបញ្ហា ឬត្រូវការជំនួយ។';

export function createDefaultSettings(demoSeeded = false): AppSettings {
  return {
    id: 'app',
    schemaVersion: 1,
    schoolName: demoSeeded ? 'សាលារៀន ព្រះអាទិត្យរះ (Sunrise School)' : '',
    teacherName: demoSeeded ? 'ពេជ្រ ស្រីនាង (Sreyneang Pich)' : '',
    theme: 'light',
    language: 'km',
    followUpTemplateEn: DEFAULT_FOLLOW_UP_EN,
    followUpTemplateKh: DEFAULT_FOLLOW_UP_KH,
    pinHash: null,
    pinSalt: null,
    pinLength: 4,
    autoLockMinutes: 5,
    privacyBlur: false,
    lastBackupAt: null,
    demoSeeded,
    onboardingCompleted: demoSeeded,
    updatedAt: getLocalTimestamp(),
  };
}

export interface DemoPayload {
  classes: ClassRecord[];
  students: StudentRecord[];
  sessions: SessionRecord[];
  attendance: AttendanceRecord[];
  permissions: PermissionRecord[];
}

export function buildDemoData(now: Date = new Date()): DemoPayload {
  const today = getLocalDateStr(now);
  const createdTs = getLocalTimestamp(new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000));

  const morningClass: ClassRecord = {
    id: 'cls_eng4',
    name: 'Morning English Level 4',
    color: '#4F46E5',
    meetingDays: [1, 3, 5], // Mon, Wed, Fri
    startTime: '08:00',
    endTime: '09:30',
    createdAt: createdTs,
    updatedAt: createdTs,
  };

  const afternoonClass: ClassRecord = {
    id: 'cls_comp',
    name: 'Afternoon Computer',
    color: '#0EA5E9',
    meetingDays: [2, 4, 6], // Tue, Thu, Sat
    startTime: '14:00',
    endTime: '15:30',
    createdAt: createdTs,
    updatedAt: createdTs,
  };

  const classes = [morningClass, afternoonClass];

  const students: StudentRecord[] = [
    // Morning English Level 4 (6 students)
    {
      id: 'stu_01',
      classId: 'cls_eng4',
      name: 'សុខ ដារ៉ា (Sok Dara)',
      nickname: 'Dara',
      studentCode: 'ENG-001',
      contact: '012 482 910',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_02',
      classId: 'cls_eng4',
      name: 'ចាន់ សុភា (Chan Sophea)',
      nickname: 'Sophea',
      studentCode: 'ENG-002',
      contact: '015 734 221',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_03',
      classId: 'cls_eng4',
      name: 'លី វិសាល (Ly Visal)',
      nickname: 'Visal',
      studentCode: 'ENG-003',
      contact: '011 890 345',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_04',
      classId: 'cls_eng4',
      name: 'កែវ ស្រីនិច (Keo Sreynich)',
      nickname: 'Nich',
      studentCode: 'ENG-004',
      contact: '092 611 478',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_05',
      classId: 'cls_eng4',
      name: 'ហេង ភារម្យ (Heng Phearum)',
      nickname: 'Rum',
      studentCode: 'ENG-005',
      contact: '077 503 192',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_06',
      classId: 'cls_eng4',
      name: 'រ៉េន មករា (Ren Makara)',
      nickname: 'Makara',
      studentCode: 'ENG-006',
      contact: '010 349 886',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    // Afternoon Computer (6 students)
    {
      id: 'stu_07',
      classId: 'cls_comp',
      name: 'វ៉ាន់ សុវណ្ណ (Vann Sovann)',
      nickname: 'Vann',
      studentCode: 'CMP-001',
      contact: '016 229 405',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_08',
      classId: 'cls_comp',
      name: 'មាស កញ្ញា (Meas Kanha)',
      nickname: 'Kanha',
      studentCode: 'CMP-002',
      contact: '017 918 654',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_09',
      classId: 'cls_comp',
      name: 'គឹម ពិសិដ្ឋ (Kim Piseth)',
      nickname: 'Seth',
      studentCode: 'CMP-003',
      contact: '096 445 771',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_10',
      classId: 'cls_comp',
      name: 'ស៊ុន ធីតា (Sun Thida)',
      nickname: 'Thida',
      studentCode: 'CMP-004',
      contact: '089 312 009',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_11',
      classId: 'cls_comp',
      name: 'នី បញ្ញា (Ny Panha)',
      nickname: 'Panha',
      studentCode: 'CMP-005',
      contact: '093 704 118',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
    {
      id: 'stu_12',
      classId: 'cls_comp',
      name: 'អ៊ុក ស្រីមុំ (Ouk Sreymom)',
      nickname: 'Mom',
      studentCode: 'CMP-006',
      contact: '012 880 532',
      archived: false,
      archivedAt: null,
      createdAt: createdTs,
      updatedAt: createdTs,
    },
  ];

  const sessions: SessionRecord[] = [];
  const attendance: AttendanceRecord[] = [];
  const permissions: PermissionRecord[] = [];

  // Deterministic realistic patterns for each student across the last 14 days (excluding Today)
  const lateReasons = ['traffic', 'family', 'personal'];
  const absentReasons = ['sick', 'no_notice', 'family'];

  for (const cls of classes) {
    const classStudents = students.filter((s) => s.classId === cls.id);
    let sessionIdx = 0;

    for (let offset = -14; offset <= -1; offset += 1) {
      const dateStr = addDays(today, offset);
      const dow = getDayOfWeek(dateStr);
      if (!cls.meetingDays.includes(dow)) continue;

      const sessionTs = `${dateStr}T${cls.startTime}:00`;
      sessions.push({
        id: makeSessionId(cls.id, dateStr),
        classId: cls.id,
        date: dateStr,
        status: 'active',
        note: '',
        createdAt: sessionTs,
        updatedAt: sessionTs,
      });

      classStudents.forEach((student, stuIdx) => {
        // Create varied, realistic patterns:
        // - stu_03 & stu_09 have several absences/lates (useful for Needs Attention in Phase 2)
        // - stu_01 & stu_08 have strong on-time streaks
        let status: AttendanceStatus = 'present';
        let reason: string | null = null;
        let note = '';
        let minutesLate: number | null = null;

        if (student.id === 'stu_03') {
          if (sessionIdx % 2 === 0) {
            status = 'absent';
            reason = absentReasons[sessionIdx % absentReasons.length];
            note = reason === 'sick' ? 'Fever, parent messaged' : '';
          } else {
            status = 'late';
            reason = 'traffic';
            minutesLate = 12 + (sessionIdx % 3) * 6;
          }
        } else if (student.id === 'stu_05') {
          if (sessionIdx === 1 || sessionIdx === 3 || sessionIdx === 4 || sessionIdx === 5) {
            status = 'late';
            reason = lateReasons[sessionIdx % lateReasons.length];
            minutesLate = 8 + sessionIdx * 3;
            note = reason === 'traffic' ? 'Rain on main road' : '';
          }
        } else if (student.id === 'stu_02' && sessionIdx === 2) {
          status = 'permission';
          reason = 'family';
          note = 'Family ceremony';
        } else if (student.id === 'stu_09') {
          if (sessionIdx % 2 === 1) {
            status = 'absent';
            reason = 'no_notice';
          } else if (sessionIdx === 2) {
            status = 'late';
            reason = 'traffic';
            minutesLate = 15;
          }
        } else if (student.id === 'stu_11' && (sessionIdx === 0 || sessionIdx === 3)) {
          status = 'late';
          reason = 'traffic';
          minutesLate = 10;
        } else if (student.id === 'stu_10' && sessionIdx === 4) {
          status = 'permission';
          reason = 'sick';
          note = 'Dental appointment';
        } else if ((sessionIdx + stuIdx) % 11 === 0 && student.id !== 'stu_01' && student.id !== 'stu_08') {
          status = 'late';
          reason = 'personal';
          minutesLate = 7;
        }

        attendance.push({
          id: makeAttendanceId(cls.id, dateStr, student.id),
          classId: cls.id,
          studentId: student.id,
          date: dateStr,
          status,
          reason,
          note,
          minutesLate,
          sourcePermissionId: null,
          createdAt: sessionTs,
          updatedAt: sessionTs,
        });
      });

      sessionIdx += 1;
    }
  }

  // Add one realistic pre-logged permission starting today for 2 days
  const samplePerm: PermissionRecord = {
    id: 'perm_demo_1',
    classId: 'cls_eng4',
    studentId: 'stu_06',
    startDate: today,
    endDate: addDays(today, 1),
    reason: 'family',
    note: 'Visiting grandparents in Battambang',
    createdAt: createdTs,
    updatedAt: createdTs,
  };
  permissions.push(samplePerm);

  return { classes, students, sessions, attendance, permissions };
}
