import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { createClub, isClubMember } from '../src/db/clubs.js';
import { acceptClubInvitation, inboxFor, sendClubInvitation, updateInbox } from '../src/db/inbox.js';
import { changeFriendship, friendCode } from '../src/db/social.js';

it('deduplicates club invitations and restricts acceptance and read receipts to the recipient', () => {
  const owner = randomUUID();
  const guest = randomUUID();
  const outsider = randomUUID();
  const club = createClub(owner, 'Friday club')!;
  expect(sendClubInvitation(owner, club, friendCode(guest))).toBeUndefined();
  changeFriendship(owner, friendCode(guest), 'request');
  changeFriendship(guest, friendCode(owner), 'accept');
  expect(sendClubInvitation(owner, club, friendCode(guest))).toBe(guest);
  sendClubInvitation(owner, club, friendCode(guest));
  const [invite] = inboxFor(guest);
  expect(inboxFor(guest)).toHaveLength(1);
  updateInbox(outsider, invite.id, 'dismissed');
  expect(inboxFor(guest)[0].unread).toBe(true);
  expect(acceptClubInvitation(outsider, invite.id)).toBe(false);
  expect(acceptClubInvitation(guest, invite.id)).toBe(true);
  expect(isClubMember(club, guest)).toBe(true);
  expect(inboxFor(guest)).toEqual([]);
});
