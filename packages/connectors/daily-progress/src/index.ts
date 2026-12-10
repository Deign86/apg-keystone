import type { Connector } from '@keystone/core';
import logo from './logo.png';

// The APG Daily Progress Report (Deign86/apg-daily-progress-report): the interns' daily tasks, listings and
// inquiries, with their school and turnover reports. It is a web app that keeps its records in the company's
// Google Drive and signs in there itself, so its shortcut on Home opens it in the default browser.

const DAILY_PROGRESS_REPORT = 'https://apg-daily-progress-report.vercel.app';

export const dailyProgressConnector: Connector = {
  id: 'daily-progress',
  name: 'Daily Progress Report',
  tag: 'DPR',
  logo,
  open: ({ system }) => system.openUrl(DAILY_PROGRESS_REPORT),
};
