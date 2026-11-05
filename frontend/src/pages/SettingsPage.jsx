import { PageLayout } from '@/components/ui';
import DeviceTypesManager from '@/components/settings/DeviceTypesManager';

export function SettingsPage() {
  return (
    <PageLayout title="Settings" subtitle="Manage application settings">
      <div className="space-y-6">
        {/* Device Types Section */}
        <div>
          <DeviceTypesManager />
        </div>

        {/* Future sections can be added here (e.g., General Settings) */}
      </div>
    </PageLayout>
  );
}
