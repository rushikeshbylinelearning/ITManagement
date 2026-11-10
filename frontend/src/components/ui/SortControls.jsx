import Select from './Select';

const SORT_ORDER_OPTIONS = [
  { value: 'asc', label: 'Ascending' },
  { value: 'desc', label: 'Descending' },
];

export default function SortControls({
  sortBy,
  sortOrder,
  onSortByChange,
  onSortOrderChange,
  options,
}) {
  return (
    <>
      <div className="filter-select">
        <Select
          aria-label="Sort by"
          placeholder={null}
          value={sortBy}
          onChange={(event) => onSortByChange(event.target.value)}
          options={options}
        />
      </div>
      <div className="filter-select">
        <Select
          aria-label="Sort order"
          placeholder={null}
          value={sortOrder}
          onChange={(event) => onSortOrderChange(event.target.value)}
          options={SORT_ORDER_OPTIONS}
        />
      </div>
    </>
  );
}
