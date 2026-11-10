import { FileQuestion } from 'lucide-react';
import Button from './Button';

const EmptyState = ({
  icon: Icon = FileQuestion,
  title = 'No data found',
  description = 'Get started by creating a new item.',
  action,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Icon className="w-full h-full" />
      </div>
      <h3 className="empty-state-title">{title}</h3>
      {description && (
        <p className="empty-state-description">{description}</p>
      )}
      {action && onAction && (
        <Button onClick={onAction}>
          {actionLabel || action}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;
