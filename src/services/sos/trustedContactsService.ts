import type { TrustedContact, TrustedPriority, UserProfile } from '../../types/models';
import { validateEmail, validateName } from '../../utils/validation';
import { saveUserProfileUpdate } from '../firebase/authService';

export async function addOrUpdateTrustedContact(
  user: UserProfile,
  contact: { contactId?: string; name: string; email: string; priority: TrustedPriority }
): Promise<UserProfile> {
  if (user.role !== 'USER') {
    throw new Error('Only Normal User accounts can manage trusted contacts.');
  }
  const nameErr = validateName(contact.name);
  if (nameErr) throw new Error(nameErr);

  const emailErr = validateEmail(contact.email);
  if (emailErr) throw new Error(emailErr);

  const normalizedEmail = contact.email.trim().toLowerCase();
  if (normalizedEmail === user.email.toLowerCase()) {
    throw new Error('You cannot add yourself as a trusted contact.');
  }

  const existingIdx = user.trustedContacts.findIndex(
    (c) =>
      c.email.toLowerCase() === normalizedEmail ||
      (contact.contactId !== undefined && c.contactId === contact.contactId)
  );

  let nextContacts: TrustedContact[];
  if (existingIdx >= 0) {
    nextContacts = user.trustedContacts.map((item, idx) =>
      idx === existingIdx
        ? { ...item, name: contact.name.trim(), priority: contact.priority }
        : item
    );
  } else {
    const newContact: TrustedContact = {
      contactId:
        contact.contactId ?? `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: contact.name.trim(),
      email: normalizedEmail,
      priority: contact.priority,
      addedAt: Date.now(),
    };
    nextContacts = [...user.trustedContacts, newContact];
  }

  const updated: UserProfile = {
    ...user,
    trustedContacts: nextContacts,
  };
  await saveUserProfileUpdate(updated);
  return updated;
}

export async function removeTrustedContact(
  user: UserProfile,
  contactId: string
): Promise<UserProfile> {
  if (user.role !== 'USER') {
    throw new Error('Only Normal User accounts can manage trusted contacts.');
  }
  const updated: UserProfile = {
    ...user,
    trustedContacts: user.trustedContacts.filter((c) => c.contactId !== contactId),
  };
  await saveUserProfileUpdate(updated);
  return updated;
}

export async function seedDefaultDemoContactsIfEmpty(
  user: UserProfile,
  availableResponders: UserProfile[]
): Promise<UserProfile> {
  if (user.role !== 'USER' || user.trustedContacts.length > 0) return user;
  const primary = availableResponders.find((r) => r.email === 'priya@sos.sim') ?? availableResponders[0];
  const secondary = availableResponders.find((r) => r.email === 'vikram@sos.sim') ?? availableResponders[1];

  let next = user;
  if (primary) {
    next = await addOrUpdateTrustedContact(next, {
      contactId: primary.uid,
      name: primary.name,
      email: primary.email,
      priority: 'PRIMARY',
    });
  }
  if (secondary && secondary.uid !== primary?.uid) {
    next = await addOrUpdateTrustedContact(next, {
      contactId: secondary.uid,
      name: secondary.name,
      email: secondary.email,
      priority: 'SECONDARY',
    });
  }
  return next;
}
