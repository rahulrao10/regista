import type { Document } from "mongodb";
import type { User } from "@shared/contracts";

/** The only parts of a user record that travel with a name. Never spread the stored document. */
export const publicUser = (user: Document): User => ({
  id: user.id,
  email: user.email,
  name: user.name,
  initials: user.initials,
  avatarColor: user.avatarColor,
  ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  active: Boolean(user.active),
});
