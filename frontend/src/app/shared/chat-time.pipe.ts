import { formatDate } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';

/** Today: "1:31 PM". Any other day: "Dec 30, 4:40 PM", so an old message doesn't look new. */
@Pipe({ name: 'chatTime' })
export class ChatTimePipe implements PipeTransform {
  transform(value: string | null, now = new Date()): string {
    if (!value) return '';
    const date = new Date(value);
    return formatDate(date, date.toDateString() === now.toDateString() ? 'h:mm a' : 'MMM d, h:mm a', 'en-US');
  }
}
