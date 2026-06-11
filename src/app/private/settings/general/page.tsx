'use client';
import { GeneralSettingsForm } from '@/features/settings/GeneralSettingsForm';

export default function GeneralSettingsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-blue-50 to-brand/5">
      <div className="container mx-auto px-6 py-8">
        <GeneralSettingsForm />
      </div>
    </div>
  );
}
