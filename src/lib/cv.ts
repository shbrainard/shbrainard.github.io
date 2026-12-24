import cv from '../data/cv.json';

// src/data/cv.json is the one record of positions, education, talks,
// memberships and activities. The CV page reads it here, and the PDF
// biographical sketch is generated from the same file.

export const { positions, education, memberships, activities } = cv;

// Invited talks from the five years before the given date, newest first.
// The PDF applies the same window.
export function recentTalks(today: Date) {
  const cutoff = new Date(Date.UTC(today.getUTCFullYear() - 5, today.getUTCMonth(), today.getUTCDate()));
  return cv.talks
    .filter((talk) => new Date(`${talk.date}T00:00:00Z`) >= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function longDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function years(start: number, end: number | null): string {
  return `${start} to ${end ?? 'present'}`;
}

// In cv.json, text between asterisks is set in italics.
export function emphasized(text: string): { text: string; italic: boolean }[] {
  return text
    .split('*')
    .map((part, i) => ({ text: part, italic: i % 2 === 1 }))
    .filter((part) => part.text !== '');
}
