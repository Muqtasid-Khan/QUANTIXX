/**
 * Phase 0 Adversarial Security Rule Verification Matrix for QUANTIX Firestore Rules.
 * Intended for validation with @firebase/rules-unit-testing against Firestore Emulator.
 */
export interface AdversarialPayloadCase {
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    name: '01_unauthenticated_portfolio_create',
    actorUid: null,
    emailVerified: false,
    operation: 'create',
    path: 'portfolios/p_unauth',
    payload: { id: 'p_unauth', ownerId: 'u1', name: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02_unverified_email_profile_create',
    actorUid: 'u1',
    emailVerified: false,
    operation: 'create',
    path: 'users/u1',
    payload: {
      uid: 'u1',
      displayName: 'Unverified',
      institution: 'PSX Lab',
      role: 'researcher',
      preferredMode: 'explore',
      defaultCapital: 1000000,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03_cross_owner_spoofing',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'portfolios/p_spoof',
    payload: { id: 'p_spoof', ownerId: 'u2', name: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04_shadow_field_injection',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'users/u1',
    payload: {
      uid: 'u1',
      displayName: 'Researcher',
      institution: 'NUST',
      role: 'researcher',
      preferredMode: 'research',
      defaultCapital: 10000000,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05_invalid_role_escalation',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'users/u1',
    payload: {
      uid: 'u1',
      displayName: 'Researcher',
      institution: 'IBA',
      role: 'admin',
      preferredMode: 'research',
      defaultCapital: 10000000,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06_invalid_doc_id_poisoning',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'portfolios/bad$id!script',
    payload: { id: 'bad$id!script', ownerId: 'u1', name: 'Bad' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07_id_field_mismatch',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'experiments/exp_1',
    payload: { id: 'exp_other', ownerId: 'u1', artifactId: 'optimizer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08_unscoped_list_query',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'list',
    path: 'portfolios',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09_timestamp_forgery',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'reports/rep_1',
    payload: {
      id: 'rep_1',
      ownerId: 'u1',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10_immutable_owner_tampering',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'update',
    path: 'portfolios/p_valid',
    payload: { ownerId: 'u2', name: 'Hijacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11_oversized_csv_payload',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'create',
    path: 'datasets/ds_huge',
    payload: {
      id: 'ds_huge',
      ownerId: 'u1',
      csvPayload: 'x'.repeat(500000),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12_cross_user_profile_read',
    actorUid: 'u1',
    emailVerified: true,
    operation: 'get',
    path: 'users/u2',
    expected: 'PERMISSION_DENIED',
  },
];
