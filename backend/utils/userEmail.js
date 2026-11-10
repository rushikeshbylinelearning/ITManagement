const EMAIL_DOMAIN = 'bylinelearning.com';

const normalizeEmailPart = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();

const getNameParts = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .map(normalizeEmailPart)
    .filter(Boolean);

const emailCandidates = (name) => {
  const parts = getNameParts(name);
  const firstName = parts[0] || 'user';
  const lastName = parts.length > 1 ? parts[parts.length - 1] : '';
  const preferred = `${firstName}@${EMAIL_DOMAIN}`;
  const duplicateName = `${firstName}${lastName ? `.${lastName}` : ''}`;

  return {
    preferred,
    duplicateBase: duplicateName,
  };
};

const selectUniqueBylineEmail = (name, usedEmails) => {
  const normalizedUsed = usedEmails instanceof Set
    ? usedEmails
    : new Set((usedEmails || []).map((email) => String(email).toLowerCase()));
  const { preferred, duplicateBase } = emailCandidates(name);

  if (!normalizedUsed.has(preferred)) return preferred;

  let candidate = `${duplicateBase}@${EMAIL_DOMAIN}`;
  let suffix = 2;
  while (normalizedUsed.has(candidate)) {
    candidate = `${duplicateBase}${suffix}@${EMAIL_DOMAIN}`;
    suffix += 1;
  }
  return candidate;
};

const generateUniqueBylineEmail = async (name, UserModel) => {
  const { preferred, duplicateBase } = emailCandidates(name);
  const escapedBase = duplicateBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const possibleConflicts = await UserModel.find({
    $or: [
      { email: preferred },
      {
        email: new RegExp(
          `^${escapedBase}\\d*@${EMAIL_DOMAIN.replace('.', '\\.')}$`,
          'i'
        ),
      },
    ],
  }).select('email').lean();
  const usedEmails = new Set(
    possibleConflicts.map((user) => String(user.email).toLowerCase())
  );

  return selectUniqueBylineEmail(name, usedEmails);
};

module.exports = {
  EMAIL_DOMAIN,
  generateUniqueBylineEmail,
  selectUniqueBylineEmail,
};
