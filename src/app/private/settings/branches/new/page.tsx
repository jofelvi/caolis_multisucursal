'use client';
import { BranchForm } from '@/features/settings/BranchForm';

export default function NewBranchPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-blue-50 to-brand/5">
      <div className="container mx-auto px-6 py-8">
        <BranchForm isNew={true} />
      </div>
    </div>
  );
}
