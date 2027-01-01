import { PageTitle } from "@/components/ui";
import { SettingsNav } from "@/components/settings/settings-nav";
import { DeviceCard } from "@/components/settings/device-card";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <PageTitle title="Settings" />
      <DeviceCard passwordSetting="SHELFWISE_PASSWORD" />
      <SettingsNav />
      {children}
    </div>
  );
}
