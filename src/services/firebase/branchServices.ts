/**
 * Branch Services using REST API
 */

import {
  getDocumentById,
  createDocument,
  updateDocument,
  queryDocuments,
} from './firestoreRest';
import { Branch, BranchSettings } from '@/modelTypes/branch';
import { Organization } from '@/modelTypes/organization';
import { UserBranch } from '@/modelTypes/userBranch';
import { CurrencyEnum } from '@/shared';

// Collections
const BRANCHES_COLLECTION = 'branches';
const BRANCH_SETTINGS_COLLECTION = 'branchSettings';
const ORGANIZATIONS_COLLECTION = 'organizations';
const USER_BRANCHES_COLLECTION = 'userBranches';

// Type converters - simplify for REST API (dates come as strings)
const convertBranchSettings = (data: Record<string, unknown>): BranchSettings => {
  return {
    currency: (data.currency as string) || 'USD',
    language: ((data.locale as string)?.split('-')[0]) || 'es',
    timezone: (data.timezone as string) || 'America/Caracas',
    dateFormat: 'DD/MM/YYYY',
    taxRate: ((data.taxRate as number) || 0) * 100,
    enableTips: (data.tipEnabled as boolean) ?? false,
    defaultTipPercentage: ((data.tipPercentageSuggestions as number[])?.[0]) || 0,
    businessHours: (data.businessHours as BranchSettings['businessHours']) || {
      monday: { isOpen: true, openTime: '08:00', closeTime: '22:00' },
      tuesday: { isOpen: true, openTime: '08:00', closeTime: '22:00' },
      wednesday: { isOpen: true, openTime: '08:00', closeTime: '22:00' },
      thursday: { isOpen: true, openTime: '08:00', closeTime: '22:00' },
      friday: { isOpen: true, openTime: '08:00', closeTime: '22:00' },
      saturday: { isOpen: true, openTime: '08:00', closeTime: '22:00' },
      sunday: { isOpen: true, openTime: '10:00', closeTime: '20:00' },
    },
    paymentMethods: (data.enabledPaymentMethods as BranchSettings['paymentMethods']) || {
      cash: true,
      card: true,
      digitalWallet: true,
      bankTransfer: true,
    },
    receiptSettings: {
      showLogo: true,
      showTaxNumber: (data.receiptShowTaxId as boolean) ?? true,
      footerMessage: (data.receiptFooterMessage as string) || 'Gracias por su compra',
      autoprint: false,
    },
    notifications: (data.emailNotifications as BranchSettings['notifications']) || {
      lowStock: true,
      newOrders: true,
      dailyReports: false,
      systemAlerts: true,
    },
  } as BranchSettings;
};

// Branch Services
export const branchService = {
  // Get all branches for an organization
  async getByOrganization(organizationId: string): Promise<Branch[]> {
    const branches = await queryDocuments<Branch>(
      BRANCHES_COLLECTION,
      'organizationId',
      'EQUAL',
      organizationId
    );

    // Filter active branches and sort in memory
    return branches
      .filter((branch) => branch.isActive)
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) {
          return a.isDefault ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  },

  // Get branch by ID
  async getById(id: string): Promise<Branch | null> {
    return await getDocumentById<Branch>(BRANCHES_COLLECTION, id);
  },

  // Create new branch
  async create(branchData: Omit<Branch, 'id'>): Promise<Branch> {
    console.log('Creating new branch:', branchData);

    try {
      const newBranch = await createDocument<Branch>(BRANCHES_COLLECTION, {
        ...branchData,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Omit<Branch, 'id'>);

      console.log('Branch created with ID:', newBranch.id);
      return newBranch;
    } catch (error) {
      console.error('Error creating branch:', error);
      throw error;
    }
  },

  // Update branch
  async update(id: string, updates: Partial<Branch>): Promise<void> {
    await updateDocument(BRANCHES_COLLECTION, id, {
      ...updates,
      updatedAt: new Date(),
    });
  },

  // Delete branch (soft delete)
  async delete(id: string): Promise<void> {
    await updateDocument(BRANCHES_COLLECTION, id, {
      isActive: false,
      updatedAt: new Date(),
    });
  },

  // Set as default branch for organization
  async setAsDefault(branchId: string, organizationId: string): Promise<void> {
    // First, remove default from all branches in organization
    const branches = await this.getByOrganization(organizationId);
    const updatePromises = branches.map((branch) =>
      this.update(branch.id, { isDefault: false }),
    );
    await Promise.all(updatePromises);

    // Set the selected branch as default
    await this.update(branchId, { isDefault: true });
  },
};

// Branch Settings Services
export const branchSettingsService = {
  // Get settings by branch ID
  async getByBranchId(branchId: string): Promise<BranchSettings | null> {
    const results = await queryDocuments<Record<string, unknown>>(
      BRANCH_SETTINGS_COLLECTION,
      'branchId',
      'EQUAL',
      branchId
    );

    if (results.length === 0) return null;

    return convertBranchSettings(results[0]);
  },

  // Create default settings for new branch
  async createDefault(
    branchId: string,
    userId: string,
  ): Promise<BranchSettings> {
    const firebaseSettings = {
      branchId,
      currency: CurrencyEnum.USD,
      locale: 'es-VE',
      timezone: 'America/Caracas',
      taxRate: 0.17,
      taxName: 'IVA',
      taxIncluded: false,
      serviceChargeEnabled: true,
      serviceChargeRate: 0.1,
      serviceChargeName: 'Cargo por servicio',
      tipEnabled: true,
      tipSuggestions: [1, 2, 3, 5],
      tipPercentageSuggestions: [10, 15, 20],
      receiptFooterMessage: 'Gracias por su compra',
      receiptShowTaxId: true,
      receiptShowLocation: true,
      allowNegativeInventory: false,
      requireCustomerForOrders: false,
      autoGenerateOrderNumbers: true,
      orderNumberPrefix: 'ORD-',
      businessHours: {
        monday: { isOpen: true, openTime: '09:00', closeTime: '22:00' },
        tuesday: { isOpen: true, openTime: '09:00', closeTime: '22:00' },
        wednesday: { isOpen: true, openTime: '09:00', closeTime: '22:00' },
        thursday: { isOpen: true, openTime: '09:00', closeTime: '22:00' },
        friday: { isOpen: true, openTime: '09:00', closeTime: '22:00' },
        saturday: { isOpen: true, openTime: '09:00', closeTime: '22:00' },
        sunday: { isOpen: false, openTime: '09:00', closeTime: '22:00' },
      },
      enabledPaymentMethods: {
        cash: true,
        card: true,
        transfer: true,
        pagoMovil: true,
      },
      emailNotifications: {
        newOrders: true,
        lowStock: true,
        dailyReports: false,
      },
      integrations: {},
      updatedBy: userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await createDocument<Record<string, unknown>>(
      BRANCH_SETTINGS_COLLECTION,
      firebaseSettings
    );

    return convertBranchSettings(result);
  },

  // Get settings by ID
  async getById(id: string): Promise<BranchSettings | null> {
    const result = await getDocumentById<Record<string, unknown>>(
      BRANCH_SETTINGS_COLLECTION,
      id
    );

    if (!result) return null;

    return convertBranchSettings(result);
  },

  // Update settings
  async update(
    branchId: string,
    updates: Partial<BranchSettings>,
    userId: string,
  ): Promise<void> {
    console.log('Updating branch settings:', { branchId, updates, userId });

    const results = await queryDocuments<{ id: string }>(
      BRANCH_SETTINGS_COLLECTION,
      'branchId',
      'EQUAL',
      branchId
    );

    if (results.length === 0) {
      console.error('Branch settings not found for branchId:', branchId);
      throw new Error('Branch settings not found');
    }

    console.log('Found branch settings document:', results[0].id);

    // Convert domain model updates to Firebase structure
    const firebaseUpdates: Record<string, unknown> = {};

    if (updates.currency) firebaseUpdates.currency = updates.currency;
    if (updates.language) firebaseUpdates.locale = `${updates.language}-VE`;
    if (updates.timezone) firebaseUpdates.timezone = updates.timezone;
    if (updates.dateFormat) firebaseUpdates.dateFormat = updates.dateFormat;
    if (updates.taxRate !== undefined)
      firebaseUpdates.taxRate = updates.taxRate / 100;
    if (updates.enableTips !== undefined)
      firebaseUpdates.tipEnabled = updates.enableTips;
    if (updates.defaultTipPercentage !== undefined) {
      firebaseUpdates.tipPercentageSuggestions = [updates.defaultTipPercentage];
    }

    console.log('Firebase updates to apply:', firebaseUpdates);

    try {
      await updateDocument(BRANCH_SETTINGS_COLLECTION, results[0].id, {
        ...firebaseUpdates,
        updatedAt: new Date(),
        updatedBy: userId,
      });
      console.log('Branch settings updated successfully');
    } catch (error) {
      console.error('Error updating branch settings:', error);
      throw error;
    }
  },
};

// Organization Services
export const organizationService = {
  // Get organization by ID
  async getById(id: string): Promise<Organization | null> {
    return await getDocumentById<Organization>(ORGANIZATIONS_COLLECTION, id);
  },

  // Get organizations by owner
  async getByOwner(ownerId: string): Promise<Organization[]> {
    const organizations = await queryDocuments<Organization>(
      ORGANIZATIONS_COLLECTION,
      'ownerId',
      'EQUAL',
      ownerId
    );

    // Filter active organizations and sort in memory
    return organizations
      .filter((org) => org.isActive)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  // Create organization
  async create(orgData: Omit<Organization, 'id'>): Promise<Organization> {
    return await createDocument<Organization>(ORGANIZATIONS_COLLECTION, {
      ...orgData,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Omit<Organization, 'id'>);
  },

  // Update organization
  async update(id: string, updates: Partial<Organization>): Promise<void> {
    await updateDocument(ORGANIZATIONS_COLLECTION, id, {
      ...updates,
      updatedAt: new Date(),
    });
  },
};

// User Branch Services
export const userBranchService = {
  // Get branches for user
  async getByUserId(userId: string): Promise<UserBranch[]> {
    const userBranches = await queryDocuments<UserBranch>(
      USER_BRANCHES_COLLECTION,
      'userId',
      'EQUAL',
      userId
    );

    // Filter active branches and sort in memory
    return userBranches
      .filter((ub) => ub.isActive)
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) {
          return a.isDefault ? -1 : 1;
        }
        const dateA = new Date(a.createdAt as unknown as string).getTime();
        const dateB = new Date(b.createdAt as unknown as string).getTime();
        return dateA - dateB;
      });
  },

  // Add user to branch
  async addUserToBranch(
    userBranchData: Omit<UserBranch, 'id'>,
  ): Promise<UserBranch> {
    return await createDocument<UserBranch>(USER_BRANCHES_COLLECTION, {
      ...userBranchData,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Omit<UserBranch, 'id'>);
  },

  // Get by ID
  async getById(id: string): Promise<UserBranch | null> {
    return await getDocumentById<UserBranch>(USER_BRANCHES_COLLECTION, id);
  },

  // Update user branch
  async update(id: string, updates: Partial<UserBranch>): Promise<void> {
    await updateDocument(USER_BRANCHES_COLLECTION, id, {
      ...updates,
      updatedAt: new Date(),
    });
  },

  // Set default branch for user
  async setDefaultBranch(userId: string, branchId: string): Promise<void> {
    // First, remove default from all user branches
    const userBranches = await this.getByUserId(userId);
    const updatePromises = userBranches.map((ub) =>
      this.update(ub.id, { isDefault: false }),
    );
    await Promise.all(updatePromises);

    // Set the selected branch as default
    const targetUserBranch = userBranches.find(
      (ub) => ub.branchId === branchId,
    );
    if (targetUserBranch) {
      await this.update(targetUserBranch.id, { isDefault: true });
    }
  },

  // Remove user from branch
  async removeUserFromBranch(userId: string, branchId: string): Promise<void> {
    // For REST API, we do soft delete instead of hard delete
    const userBranches = await this.getByUserId(userId);
    const targetUserBranch = userBranches.find(
      (ub) => ub.branchId === branchId,
    );

    if (targetUserBranch) {
      await this.update(targetUserBranch.id, { isActive: false });
    }
  },
};
