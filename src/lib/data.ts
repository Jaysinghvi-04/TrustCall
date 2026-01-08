export type CallRecord = {
  id: string;
  caller: string;
  phoneNumber: string;
  date: string;
  duration: string;
  avgScore: number;
  verdict: 'Trusted' | 'Suspicious' | 'Compromised';
};

export const callHistoryData: CallRecord[] = [
  {
    id: '1',
    caller: 'Alice Johnson',
    phoneNumber: '(555) 123-4567',
    date: '2024-07-29',
    duration: '04:32',
    avgScore: 92,
    verdict: 'Trusted',
  },
  {
    id: '2',
    caller: 'Unknown Number',
    phoneNumber: '(555) 987-6543',
    date: '2024-07-29',
    duration: '02:11',
    avgScore: 34,
    verdict: 'Suspicious',
  },
  {
    id: '3',
    caller: 'Bob Williams',
    phoneNumber: '(555) 555-1212',
    date: '2024-07-28',
    duration: '15:01',
    avgScore: 88,
    verdict: 'Trusted',
  },
  {
    id: '4',
    caller: 'Bank Support',
    phoneNumber: '(555) 246-8135',
    date: '2024-07-27',
    duration: '01:45',
    avgScore: 15,
    verdict: 'Compromised',
  },
    {
    id: '5',
    caller: 'Charlie Brown',
    phoneNumber: '(555) 314-1592',
    date: '2024-07-27',
    duration: '08:56',
    avgScore: 95,
    verdict: 'Trusted',
  },
];
