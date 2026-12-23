import { Service, ServiceStatus, SubService, User } from '../types';
import { storageService } from './storageService';
import { generateId } from '../utils/idUtils';
import { activityService } from './activityService';

export interface CreateServicePayload {
  name: string;
  description?: string;
  category?: string;
  icon?: string;
  subServices?: SubService[];
  sku?: string;
  hsnSac?: string;
  gstRate?: number;
  unit?: string;
  rate?: number;
  status?: ServiceStatus;
}

export interface ServiceOperationResult {
  success: boolean;
  message: string;
  service?: Service;
}

class ServiceManagementService {
  public async createService(
    payload: CreateServicePayload,
    actor: User | null
  ): Promise<ServiceOperationResult> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can create services.' };
    }

    const cleanName = (payload.name || '').trim();
    if (!cleanName) {
      return { success: false, message: 'Service name is required.' };
    }

    const existing = storageService.getServices();
    if (existing.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())) {
      return { success: false, message: `A service named "${cleanName}" already exists.` };
    }

    const now = new Date().toISOString();
    const newService: Service = {
      id: generateId('srv'),
      name: cleanName,
      description: payload.description?.trim() || '',
      category: payload.category?.trim() || 'Other',
      icon: payload.icon || 'layers',
      subServices: Array.isArray(payload.subServices)
        ? payload.subServices.filter((sub) => sub.name.trim().length > 0)
        : [],
      sku: payload.sku?.trim() || '',
      hsnSac: payload.hsnSac?.trim() || '',
      gstRate: payload.gstRate !== undefined ? Number(payload.gstRate) : 18,
      unit: payload.unit?.trim() || 'Service',
      rate: payload.rate !== undefined ? Math.max(0, Number(payload.rate) || 0) : 0,
      status: payload.status || 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };

    await storageService.saveService(newService);

    await activityService.recordActivity({
      taskId: 'SYSTEM',
      taskTitle: 'Service Management',
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: 'SERVICE_CREATED',
      newValue: `Created service "${newService.name}" with ${newService.subServices.length} sub-services`,
    });

    return {
      success: true,
      message: `Service "${newService.name}" created successfully.`,
      service: newService,
    };
  }

  public async updateService(
    id: string,
    updates: Partial<Service>,
    actor: User | null
  ): Promise<ServiceOperationResult> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can update services.' };
    }

    const services = storageService.getServices();
    const existing = services.find((s) => s.id === id);
    if (!existing) {
      return { success: false, message: 'Service not found.' };
    }

    const updated: Service = { ...existing };

    if (updates.name !== undefined) {
      const cleanName = updates.name.trim();
      if (!cleanName) {
        return { success: false, message: 'Service name is required.' };
      }
      const duplicate = services.find(
        (s) => s.id !== id && s.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        return { success: false, message: `Another service named "${cleanName}" already exists.` };
      }
      updated.name = cleanName;
    }

    if (updates.description !== undefined) {
      updated.description = updates.description.trim();
    }
    if (updates.category !== undefined) {
      updated.category = updates.category.trim() || 'Other';
    }
    if (updates.icon !== undefined) {
      updated.icon = updates.icon;
    }
    if (updates.subServices !== undefined) {
      updated.subServices = updates.subServices.filter((sub) => sub.name.trim().length > 0);
    }
    if (updates.status !== undefined) {
      updated.status = updates.status;
    }
    if (updates.sku !== undefined) {
      updated.sku = updates.sku.trim();
    }
    if (updates.hsnSac !== undefined) {
      updated.hsnSac = updates.hsnSac.trim();
    }
    if (updates.gstRate !== undefined) {
      updated.gstRate = Number(updates.gstRate);
    }
    if (updates.unit !== undefined) {
      updated.unit = updates.unit.trim() || 'Service';
    }
    if (updates.rate !== undefined) {
      updated.rate = Math.max(0, Number(updates.rate) || 0);
    }

    updated.updatedAt = new Date().toISOString();
    await storageService.saveService(updated);

    await activityService.recordActivity({
      taskId: 'SYSTEM',
      taskTitle: 'Service Management',
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: 'SERVICE_UPDATED',
      newValue: `Updated service "${updated.name}"`,
    });

    return {
      success: true,
      message: `Service "${updated.name}" updated successfully.`,
      service: updated,
    };
  }

  public async deleteService(
    id: string,
    actor: User | null
  ): Promise<ServiceOperationResult> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can delete services.' };
    }

    const services = storageService.getServices();
    const target = services.find((s) => s.id === id);
    if (!target) {
      return { success: false, message: 'Service not found.' };
    }

    await storageService.deleteService(id);

    await activityService.recordActivity({
      taskId: 'SYSTEM',
      taskTitle: 'Service Management',
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: 'SERVICE_DELETED',
      previousValue: target.name,
    });

    return {
      success: true,
      message: `Service "${target.name}" deleted successfully.`,
    };
  }
}

export const serviceService = new ServiceManagementService();

