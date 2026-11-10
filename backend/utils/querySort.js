const buildSort = (
  sortBy,
  sortOrder,
  allowedFields,
  defaultField = 'createdAt',
  defaultOrder = 'desc'
) => {
  const field = allowedFields.includes(sortBy) ? sortBy : defaultField;
  const direction = ['asc', '1'].includes(String(sortOrder).toLowerCase()) ? 1
    : ['desc', '-1'].includes(String(sortOrder).toLowerCase()) ? -1
      : defaultOrder === 'asc' ? 1 : -1;

  return { [field]: direction, _id: direction };
};

module.exports = { buildSort };
