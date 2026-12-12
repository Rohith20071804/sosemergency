import { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SimulationBanner } from '../../components/SimulationBanner';
import { getThemeColors, RADII, SPACING } from '../../constants/theme';
import { useAuth } from '../../hooks/useAuth';
import { listAvailableUsers } from '../../services/firebase/authService';
import {
  addOrUpdateTrustedContact,
  removeTrustedContact,
} from '../../services/sos/trustedContactsService';
import type { TrustedPriority, UserProfile } from '../../types/models';

export function TrustedContactsScreen() {
  const palette = getThemeColors(useColorScheme());
  const { user, setUserProfileState } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [priority, setPriority] = useState<TrustedPriority>('PRIMARY');
  const [responders, setResponders] = useState<UserProfile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listAvailableUsers().then((all) => {
      if (active) {
        setResponders(all.filter((u) => u.role === 'RESPONDER'));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const handleAdd = async (custom?: { contactId?: string; name: string; email: string; priority: TrustedPriority }) => {
    setError(null);
    setBusy(true);
    try {
      const updated = await addOrUpdateTrustedContact(
        user,
        custom ?? { name, email, priority }
      );
      setUserProfileState(updated);
      if (!custom) {
        setName('');
        setEmail('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePriority = async (contactId: string, currentName: string, currentEmail: string, nextPriority: TrustedPriority) => {
    await handleAdd({
      contactId,
      name: currentName,
      email: currentEmail,
      priority: nextPriority,
    });
  };

  const handleRemove = async (contactId: string) => {
    setBusy(true);
    try {
      const updated = await removeTrustedContact(user, contactId);
      setUserProfileState(updated);
    } finally {
      setBusy(false);
    }
  };

  const unlinkedResponders = responders.filter(
    (r) => !user.trustedContacts.some((c) => c.contactId === r.uid || c.email === r.email)
  );

  return (
    <ScreenContainer>
      <SimulationBanner />

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          Configured Trusted Contacts ({user.trustedContacts.length})
        </Text>
        <Text style={[styles.sub, { color: palette.textSecondary }]}>
          Primary responders receive immediate SOS dispatch; Secondary responders are alerted on
          unanswered escalation.
        </Text>

        {user.trustedContacts.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textSecondary }]}>
            No trusted contacts configured yet. Add a responder below.
          </Text>
        ) : (
          user.trustedContacts.map((c) => (
            <View
              key={c.contactId}
              style={[
                styles.contactRow,
                { backgroundColor: palette.background, borderColor: palette.border },
              ]}
            >
              <View style={styles.contactInfo}>
                <Text style={[styles.contactName, { color: palette.textPrimary }]}>{c.name}</Text>
                <Text style={[styles.contactMeta, { color: palette.textSecondary }]}>
                  {c.email} &bull; {c.priority}
                </Text>
              </View>
              <Pressable
                disabled={busy}
                onPress={() =>
                  handleTogglePriority(
                    c.contactId,
                    c.name,
                    c.email,
                    c.priority === 'PRIMARY' ? 'SECONDARY' : 'PRIMARY'
                  )
                }
                style={[styles.smallBtn, { borderColor: palette.responderBlue }]}
              >
                <Text style={[styles.smallBtnText, { color: palette.responderBlue }]}>
                  {c.priority === 'PRIMARY' ? 'Set Secondary' : 'Set Primary'}
                </Text>
              </Pressable>
              <Pressable
                disabled={busy}
                accessibilityLabel={`Remove ${c.name}`}
                onPress={() => handleRemove(c.contactId)}
                style={[styles.iconBtn, { borderColor: palette.border }]}
              >
                <Ionicons name="trash-outline" size={18} color={palette.amber} />
              </Pressable>
            </View>
          ))
        )}
      </View>

      {unlinkedResponders.length > 0 && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Quick-Add Registered Responders
          </Text>
          {unlinkedResponders.map((r) => (
            <View
              key={r.uid}
              style={[
                styles.contactRow,
                { backgroundColor: palette.background, borderColor: palette.border },
              ]}
            >
              <View style={styles.contactInfo}>
                <Text style={[styles.contactName, { color: palette.textPrimary }]}>{r.name}</Text>
                <Text style={[styles.contactMeta, { color: palette.textSecondary }]}>{r.email}</Text>
              </View>
              <Pressable
                disabled={busy}
                onPress={() =>
                  handleAdd({
                    contactId: r.uid,
                    name: r.name,
                    email: r.email,
                    priority: 'PRIMARY',
                  })
                }
                style={[styles.quickBtn, { backgroundColor: palette.responderBlue }]}
              >
                <Text style={styles.quickBtnText}>+ Primary</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Add Contact Manually</Text>
        {error && (
          <Text style={[styles.errorText, { color: palette.emergencyRed }]}>{error}</Text>
        )}
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Contact Name"
          placeholderTextColor={palette.textSecondary}
          style={[
            styles.input,
            { backgroundColor: palette.background, borderColor: palette.border, color: palette.textPrimary },
          ]}
        />
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="responder@example.com"
          placeholderTextColor={palette.textSecondary}
          autoCapitalize="none"
          keyboardType="email-address"
          style={[
            styles.input,
            { backgroundColor: palette.background, borderColor: palette.border, color: palette.textPrimary },
          ]}
        />
        <View style={styles.priorityRow}>
          {(['PRIMARY', 'SECONDARY'] as const).map((p) => (
            <Pressable
              key={p}
              onPress={() => setPriority(p)}
              style={[
                styles.priorityBtn,
                {
                  borderColor: priority === p ? palette.responderBlue : palette.border,
                  backgroundColor:
                    priority === p ? palette.responderBlueSoft : palette.background,
                },
              ]}
            >
              <Text style={[styles.priorityText, { color: palette.textPrimary }]}>{p}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          disabled={busy}
          onPress={() => handleAdd()}
          style={[styles.addBtn, { backgroundColor: palette.responderBlue }]}
        >
          <Ionicons name="person-add-outline" size={18} color="#070B14" />
          <Text style={styles.addBtnText}>Save Trusted Contact</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  sub: {
    fontSize: 12,
  },
  empty: {
    fontSize: 13,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 14,
    fontWeight: '700',
  },
  contactMeta: {
    fontSize: 11,
  },
  smallBtn: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    justifyContent: 'center',
  },
  smallBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBtn: {
    minHeight: 38,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
  quickBtnText: {
    color: '#070B14',
    fontSize: 12,
    fontWeight: '800',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  priorityBtn: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityText: {
    fontSize: 12,
    fontWeight: '700',
  },
  addBtn: {
    minHeight: 48,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  addBtnText: {
    color: '#070B14',
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
