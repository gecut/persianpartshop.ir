import type { Access, CollectionConfig } from 'payload'
import { isCatalogManager, getAdminUser } from '../../access/roles'

// Markup rates are a pricing decision owned by superadmin and manager.
const canManageCustomerTypes: Access = ({ req }) => {
  const role = getAdminUser(req.user)?.role
  return role === 'superadmin' || role === 'manager'
}

export const CustomerTypes: CollectionConfig = {
  slug: 'customer-types',
  labels: {
    singular: 'رده مشتری',
    plural: 'رده‌های مشتریان',
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'markupPercent', 'isActive'],
    group: 'مشتریان و فروش',
    description: 'رده‌های مشتریان و ضریب قیمت (Markup).',
  },
  access: {
    read: (args) => isCatalogManager(args) || getAdminUser(args.req.user)?.role === 'support',
    create: canManageCustomerTypes,
    update: canManageCustomerTypes,
    delete: canManageCustomerTypes,
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      label: 'عنوان رده',
      admin: {
        description: 'عنوان رسمی رده (مثال: همکار عمده، نماینده رسمی، مشتری عادی).',
      },
    },
    {
      name: 'markupPercent',
      min: -100,
      type: 'number',
      required: true,
      defaultValue: 0,
      label: 'ضریب قیمت (%)',
      admin: {
        description: 'درصد اثر بر قیمت پایه (منفی: تخفیف، مثبت: افزایش قیمت).',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'توضیحات و شرایط',
      admin: {
        description: 'شرایط احراز مشتری و توضیحات قرارداد این رده.',
      },
    },
    {
      name: 'isActive',
      type: 'checkbox',
      defaultValue: true,
      label: 'وضعیت انتشار',
      admin: {
        position: 'sidebar',
        description: 'فعال بودن این رده مشتری در سیستم.',
      },
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      label: 'شناسه فنی',
      admin: {
        description: 'شناسه انگلیسی یکتای رده.',
      },
    },
  ],
}
