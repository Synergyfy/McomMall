"use client";

import { Plus, Eye } from 'lucide-react';

import React, { useState } from 'react';
import Step1BasicInfo from '../components/wizard/Step1BasicInfo';
import Step2MediaContent from '../components/wizard/Step2MediaContent';
import Step3PricingInventory from '../components/wizard/Step3PricingInventory';
import Step4ShippingOptions from '../components/wizard/shipping/Step4ShippingOptions';
import Step4aFulfillmentSelection from '../components/wizard/shipping/Step4aFulfillmentSelection';
import Step4bDeliveryPricing from '../components/wizard/shipping/Step4bDeliveryPricing';
import Step5SelectCarrier from '../components/wizard/shipping/Step5SelectCarrier';
import Step5aPickupConfiguration from '../components/wizard/shipping/Step5aPickupConfiguration';
import Step5bConnectShipStation from '../components/wizard/shipping/Step5bConnectShipStation';
import Step6ShipStationConfig from '../components/wizard/shipping/Step6ShipStationConfig';
import Step7ServiceMapping from '../components/wizard/shipping/Step7ServiceMapping';
import Step7Partnership from '../components/wizard/Step7Partnership';
import Step8Finalize from '../components/wizard/Step8Finalize';
import { ProductStatusModal } from '../components/wizard/lib/ProductStatusModal';
import { useAuth } from '@/service/auth/hook';
import { useGetUserListings } from '@/service/listings/hook';
import { getBusinessTaxonomy, pickCentralBusiness } from '@/lib/central-business';
import { useAddProduct } from '@/service/store/products/hook';
import { useCreateCompositePartnershipRequest } from '@/service/partnerships/hooks';
import { parseApiError, scrollToFirstError, toSerializable } from '@/lib/form-validation';
import {
  ProductFormErrors,
  PRODUCT_ERROR_ALIASES,
  validateProductStep,
  getProductStepsToValidate,
  findFirstInvalidProductStep,
} from '../components/wizard/validation';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { useRouter, useSearchParams } from 'next/navigation';
import { RequireCapability } from '@/components/capability/RequireCapability';

export default function AddProductPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isHybridFlow = searchParams.get('hybridFlow') === 'true';
  const { user } = useAuth();
  const { data: userListings, isLoading: isLoadingListings } = useGetUserListings();
  const { mutate: addProduct, isPending } = useAddProduct();
  const { mutate: createPartnershipRequest } = useCreateCompositePartnershipRequest();

  const [step, setStep] = useState(1);
  const [isPublished, setIsPublished] = useState(false);
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);
  const [fulfillmentType, setFulfillmentType] = useState<('shipping' | 'pickup')[]>([]);
  const [shippingMethod, setShippingMethod] = useState<'existing' | 'shipstation' | null>(null);
  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    productName: '',
    plusItem: null as any,
    sector: '',
    sectorName: '',
    category: '',
    categoryName: '',
    subCategory: '',
    subCategoryName: '',
    shortDesc: '',
    fullDesc: '',
    product_type: 'physical',
    brand: '',
    gender: 'none',
    productStatus: 'published',
    hasVariants: false,
    regular_price: '',
    sale_price: '',
    sku: '',
    images: [] as string[],
    videos: [] as string[],
    stock_status: 'instock',
    quantity: 100,
    weight: '',
    length: '',
    width: '',
    height: '',
    attributes: [],
    variations: [],
    sizeGuide: {
      enabled: false,
      system: 'international',
      measurements: [],
      diagrams: { male: '', female: '', unisex: '' }
    },
    businessId: '',
    businessName: '',
    serviceProviderId: '',
    fulfillmentType: [] as string[],
    pickupInstructions: '',
    isFreeDelivery: false,
    isPaidDelivery: false,
    freeDeliveryRadius: 0,
    tags: [] as string[],
    useVariantPricing: true,
    visibility: 'public',
    enableReviews: true,
    purchaseNote: '',
    lowStockThreshold: '',
    deliveryOriginAddressId: '',
    deliveryOriginAddressLine1: '',
    deliveryOriginCity: '',
    deliveryOriginPostalCode: '',
    deliveryOriginLat: '',
    deliveryOriginLng: '',
    fileUrls: [] as string[],
    downloadLimit: '',
    downloadExpiry: '',
  });

  const updateFormData = (newData: any) => {
    setFormData((prev) => ({ ...prev, ...newData }));

    // Clear any validation error tied to the fields the user just changed so
    // the messaging stays in sync as they type.
    setErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      const next = { ...prev };
      for (const key of Object.keys(newData)) {
        const aliases = PRODUCT_ERROR_ALIASES[key] ?? [key];
        for (const alias of aliases) delete next[alias];
      }
      return next;
    });
  };

  useEffect(() => {
    // Listings are owned by MCOM Central Hub and each user has exactly one.
    // Attach new products to that business and inherit its classification
    // instead of asking the merchant to pick sector/category themselves.
    const business = pickCentralBusiness(userListings?.data);
    if (!business) return;

    const taxonomy = getBusinessTaxonomy(business as any);
    const next: Record<string, unknown> = {};

    if (formData.businessId !== business.id) {
      next.businessId = business.id;
      next.businessName = business.businessName;
    }

    const sectorValue = taxonomy.sectorId || taxonomy.sectorName;
    if (sectorValue && (formData.sector !== sectorValue || formData.sectorName !== taxonomy.sectorName)) {
      next.sector = sectorValue;
      next.sectorName = taxonomy.sectorName;
    }

    const categoryValue = taxonomy.categoryId || taxonomy.categoryName;
    if (
      categoryValue &&
      (formData.category !== categoryValue || formData.categoryName !== taxonomy.categoryName)
    ) {
      next.category = categoryValue;
      next.categoryName = taxonomy.categoryName;
    }

    const subCategoryValue = taxonomy.subCategoryId || taxonomy.subCategoryName;
    if (
      subCategoryValue &&
      (formData.subCategory !== subCategoryValue ||
        formData.subCategoryName !== taxonomy.subCategoryName)
    ) {
      next.subCategory = subCategoryValue;
      next.subCategoryName = taxonomy.subCategoryName;
    }

    if (Object.keys(next).length > 0) {
      updateFormData(next);
    }
  }, [
    userListings,
    formData.businessId,
    formData.sector,
    formData.sectorName,
    formData.category,
    formData.categoryName,
    formData.subCategory,
    formData.subCategoryName,
  ]);

  // Scroll to top of the dashboard main content container on step changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const scrollContainer = document.querySelector('main .overflow-y-auto');
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [step]);

  if (isLoadingListings) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-orange-500" />
          <p className="text-sm text-gray-500">Loading your MCOM Central business profile...</p>
        </div>
      </div>
    );
  }

  if (!userListings?.data?.length) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <div className="max-w-md rounded-2xl border border-orange-200 bg-white p-6 text-center shadow-sm">
          <h2 className="text-xl font-bold text-gray-900">Business profile required</h2>
          <p className="mt-2 text-sm text-gray-500">
            Products are attached to the business registered on MCOM Central Hub. Create or update your business there, then sign back in.
          </p>
          <button
            type="button"
            onClick={() => {
              window.location.href = `${process.env.NEXT_PUBLIC_MCOM_SOLUTIONS_URL || 'http://localhost:3000'}/dashboard/business-profile`;
            }}
            className="mt-5 w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Open MCOM Central
          </button>
        </div>
      </div>
    );
  }


  const handleSaveDraft = () => {
    if (!formData.businessId) {
      toast.error('Your business profile from MCOM Central Hub is required before saving a draft.');
      return;
    }

    if (!formData.images || formData.images.length === 0) {
      toast.error('Add at least one product image before saving a draft.');
      setErrors({ images: 'Add at least one product image before saving a draft.' });
      setStep(2);
      return;
    }

    const draftTitle = formData.productName || 'Untitled product';
    const draftPayload: Record<string, unknown> = {
      businessId: formData.businessId,
      title: draftTitle,
      productName: draftTitle,
      description:
        formData.fullDesc ||
        formData.shortDesc ||
        'Draft product — description pending.',
      shortDescription: formData.shortDesc || '',
      category: formData.categoryName || formData.category || 'Uncategorised',
      subCategory: formData.subCategoryName || formData.subCategory || undefined,
      productType: formData.product_type || 'physical',
      sku:
        formData.sku ||
        `${draftTitle.replace(/[^a-z0-9]/gi, '-').toUpperCase()}-${Math.random()
          .toString(36)
          .substring(2, 7)
          .toUpperCase()}`,
      price: parseFloat(formData.regular_price) || 0,
      stock: parseInt(formData.quantity?.toString() ?? '0') || 0,
      quantity: parseInt(formData.quantity?.toString() ?? '0') || 0,
      media: [...(formData.images || []), ...(formData.videos || [])],
      variations: formData.variations || [],
      productStatus: 'draft',
      visibility: formData.visibility || 'public',
      fulfillmentType,
    };

    const { value: safePayload } = toSerializable<Record<string, unknown>>(draftPayload);

    addProduct(safePayload as any, {
      onSuccess: () => {
        toast.success('Draft saved. You can find it under the Draft tab.');
        router.push('/dashboard/store/products');
      },
      onError: (error: any) => {
        console.error('Failed to save product draft:', error);
        const parsed = parseApiError(error, ['productName', 'title', 'businessId', 'category', 'productType']);
        setSubmitError(parsed.general || 'Failed to save draft');
        toast.error(parsed.general || 'Failed to save draft');
      },
    });
  };

  const handlePublish = () => {
    if (!formData.businessId) {
      toast.error('Your business profile from MCOM Central Hub is required before adding a product.');
      return;
    }

    if (!formData.images || formData.images.length === 0) {
      setErrors({ images: 'Add at least one product image before publishing.' });
      setStep(2);
      toast.error('Add at least one product image before publishing.');
      scrollToFirstError(document.querySelector('main') ?? undefined, { delay: 180 });
      return;
    }

    // Final gate: validate every relevant step before we send anything.
    const stepsToValidate = getProductStepsToValidate(formData, fulfillmentType);
    const firstInvalid = findFirstInvalidProductStep(formData, stepsToValidate);
    if (firstInvalid) {
      setErrors(firstInvalid.errors);
      setStep(firstInvalid.step);
      toast.error('Please complete the required details before publishing.');
      scrollToFirstError(document.querySelector('main') ?? undefined, { delay: 180 });
      return;
    }

    setErrors({});
    setSubmitError(null);

    const variantConfig = formData.attributes.map((attr: any) => ({
      name: attr.name,
      type: attr.type || 'select',
      options: attr.options.map((opt: any) => ({
        name: opt.name,
        priceModifier: opt.priceModifier || 0
      }))
    }));

    // Determine shipping method based on fulfillment and pricing
    let finalShippingMethod = 'delivery';
    if (formData.isFreeDelivery) finalShippingMethod = 'free';
    else if (fulfillmentType.includes('shipping')) finalShippingMethod = 'delivery';
    else if (fulfillmentType.includes('pickup')) finalShippingMethod = 'pickup';

    // Auto-generate SKU if empty
    const finalSku = formData.sku || (formData.productName
      ? formData.productName.replace(/[^a-z0-9]/gi, '-').toUpperCase() + '-' + Math.random().toString(36).substring(2, 7).toUpperCase()
      : 'SKU-' + Date.now());

    // Map variations and ensure SKUs exist
    const finalVariations = (formData.variations || []).map((v: any) => {
      const generatedSku = (finalSku ? `${finalSku}-${Object.values(v.combination).join('-').toUpperCase()}` : `VAR-${Math.random().toString(36).substring(2, 5).toUpperCase()}`);

      if (!formData.useVariantPricing) {
        return {
          ...v,
          price: parseFloat(formData.regular_price) || 0,
          salePrice: parseFloat(formData.sale_price) || undefined,
          sku: v.sku || generatedSku,
          stock: parseInt(formData.quantity.toString()) || 0
        };
      }
      return {
        ...v,
        sku: v.sku || generatedSku
      };
    });

    let topLevelPrice = parseFloat(formData.regular_price) || 0;
    let topLevelSalePrice = parseFloat(formData.sale_price) || undefined;
    let topLevelSku = finalSku;

    // Requirement: "if a user selects yes price sku should come from the varaition table"
    if (formData.useVariantPricing && finalVariations.length > 0) {
      const firstVar = finalVariations[0];
      if (!topLevelPrice || topLevelPrice === 0) {
        topLevelPrice = firstVar.price;
        topLevelSalePrice = firstVar.salePrice;
      }
      if (!formData.sku) {
        topLevelSku = firstVar.sku;
      }
    }

    const payload: any = {
      ...formData,
      businessId: formData.businessId,
      title: formData.productName,
      productName: formData.productName,
      description: (formData.fullDesc && formData.fullDesc.replace(/<[^>]*>/g, '').trim())
        ? formData.fullDesc
        : (formData.shortDesc?.trim() || formData.productName || ''),
      shortDescription: formData.shortDesc,
      category: formData.categoryName || formData.category,
      subCategory: formData.subCategoryName || formData.subCategory,
      productType: formData.product_type,
      sku: topLevelSku,
      price: topLevelPrice,
      salePrice: topLevelSalePrice,
      regular_price: topLevelPrice,
      sale_price: topLevelSalePrice,
      quantity: parseInt(formData.quantity.toString()) || 0,
      stock: parseInt(formData.quantity.toString()) || 0,
      media: [...(formData.images || []), ...(formData.videos || [])],
      variations: finalVariations,
      variantConfig,
      fulfillmentType: fulfillmentType,
      shippingMethod: finalShippingMethod,
      freeDeliveryRadius: formData.isFreeDelivery && String(formData.freeDeliveryRadius ?? '') !== ''
        ? parseFloat(String(formData.freeDeliveryRadius)) || 0
        : 0,
      weight: formData.weight ? parseFloat(formData.weight) : 0,
      length: formData.length ? parseFloat(formData.length) : 0,
      width: formData.width ? parseFloat(formData.width) : 0,
      height: formData.height ? parseFloat(formData.height) : 0,
      lowStockThreshold: formData.lowStockThreshold ? parseInt(formData.lowStockThreshold.toString()) : 0,
      fileUrls: formData.product_type === 'downloadable' ? formData.fileUrls : [],
      downloadLimit: formData.product_type === 'downloadable' && formData.downloadLimit ? parseInt(formData.downloadLimit.toString()) : undefined,
      downloadExpiry: formData.product_type === 'downloadable' && formData.downloadExpiry ? parseInt(formData.downloadExpiry.toString()) : undefined,
    };

    // Clean up payload to avoid backend validation errors
    delete payload.images;
    delete payload.videos;
    if (!payload.serviceProviderId) delete payload.serviceProviderId;
    if (payload.sale_price === undefined || payload.sale_price === null || isNaN(payload.sale_price)) delete payload.sale_price;
    if (payload.salePrice === undefined || payload.salePrice === null || isNaN(payload.salePrice)) delete payload.salePrice;

    // Ensure price is a positive number
    if (payload.price <= 0) payload.price = 0;
    if (payload.regular_price <= 0) payload.regular_price = 0;

    // Strip anything JSON can't serialize (e.g. a Window/DOM handle that
    // leaked into form state) so the request is never blocked by a
    // SecurityError before it is sent.
    const { value: safePayload, dropped } = toSerializable<Record<string, unknown>>(payload);
    if (process.env.NODE_ENV !== 'production' && dropped.length > 0) {
      console.warn('[add-product] Dropped non-serializable payload fields:', dropped);
    }

    addProduct(safePayload as any, {
      onSuccess: (data: any) => {
        setCreatedProductId(data.id);

        if (formData.plusItem) {
            const requestDto: any = {};
            if (formData.plusItem.type === 'product') {
                requestDto.plusProductId = formData.plusItem.id;
            } else {
                requestDto.plusServiceId = formData.plusItem.id;
            }
            // Set base product ID (the one we just created)
            requestDto.baseProductId = data.id;

            createPartnershipRequest(requestDto, {
                onSuccess: () => toast.success('Partnership request sent!'),
                onError: (err) => toast.error('Product created, but partnership request failed: ' + err.message)
            });
        }

        setIsPublished(true);
        toast.success('Product created successfully!');
      },
      onError: (error: any) => {
        console.error('Failed to add product:', error);
        const parsed = parseApiError(error, [
          'productName',
          'title',
          'businessId',
          'bussinessId',
          'category',
          'subCategory',
          'regular_price',
          'sale_price',
          'price',
          'salePrice',
          'sku',
          'description',
          'shortDescription',
          'shortDesc',
          'fullDesc',
          'quantity',
          'weight',
        ]);

        if (Object.keys(parsed.fields).length > 0) {
          // Align common backend field names with the wizard's field keys so
          // errors land under the right input.
          const normalizedFields: ProductFormErrors = { ...parsed.fields };
          if (normalizedFields.title && !normalizedFields.productName) {
            normalizedFields.productName = normalizedFields.title;
            delete normalizedFields.title;
          }
          if (normalizedFields.bussinessId && !normalizedFields.businessId) {
            normalizedFields.businessId = normalizedFields.bussinessId;
            delete normalizedFields.bussinessId;
          }
          if (normalizedFields.price && !normalizedFields.regular_price) {
            normalizedFields.regular_price = normalizedFields.price;
          }
          if (normalizedFields.salePrice && !normalizedFields.sale_price) {
            normalizedFields.sale_price = normalizedFields.salePrice;
          }
          if (normalizedFields.shortDescription && !normalizedFields.shortDesc) {
            normalizedFields.shortDesc = normalizedFields.shortDescription;
            normalizedFields.description = normalizedFields.description ?? normalizedFields.shortDesc;
          }

          setErrors(normalizedFields);

          const stepForField: Record<string, number> = {
            businessId: 1,
            productName: 1,
            title: 1,
            category: 1,
            subCategory: 1,
            description: 2,
            shortDescription: 2,
            shortDesc: 2,
            fullDesc: 2,
            fileUrls: 2,
            regular_price: 3,
            sale_price: 3,
            price: 3,
            sku: 3,
            variations: 3,
            attributes: 3,
            quantity: 3,
          };

          const firstKey = Object.keys(normalizedFields)[0];
          const targetStep = stepForField[firstKey];
          if (targetStep) {
            setStep(targetStep);
            scrollToFirstError(document.querySelector('main') ?? undefined, { delay: 200 });
          }
        }

        setSubmitError(parsed.general || 'Failed to create product');
        toast.error(parsed.general || 'Failed to create product');
      }
    });
  };

  const nextStep = (patch?: any) => {
    // Allow a step to hand over freshly-derived values (e.g. contentEditable
    // HTML) so validation sees the latest data, not the previous render.
    const merged = patch ? { ...formData, ...patch } : formData;
    if (patch) updateFormData(patch);

    // Validate the current step before allowing navigation.
    const stepErrors = validateProductStep(step, merged);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      toast.error('Please fix the highlighted fields before continuing.');
      scrollToFirstError(document.querySelector('main') ?? undefined, { delay: 80 });
      return;
    }

    setErrors({});

    if (step === 2 && (!formData.images || formData.images.length === 0)) {
      setErrors({ images: 'Add at least one product image before continuing.' });
      toast.error('Add at least one product image before continuing.');
      return;
    }

    // Branching from Step 3
    if (step === 3) {
      if (formData.product_type !== 'physical') {
        setStep(7.5);
      } else {
        const business = userListings?.data?.find((b: any) => b.id === formData.businessId);
        const modes = (business as any)?.sellingModes || (business as any)?.productSellerProfile?.sellingModes || [];
        const types: ('shipping' | 'pickup')[] = [];
        if (modes.includes('pickup') || modes.includes('inStorePickup') || modes.includes('in_store_pickup')) types.push('pickup');
        if (modes.includes('uk_shipping') || modes.includes('local_delivery') || modes.includes('nationalShipping') || modes.includes('localDelivery')) types.push('shipping');
        
        if (types.length === 0) types.push('shipping', 'pickup');
        
        setFulfillmentType(types);
        
        // Auto-skip Step 4 if only one fulfillment type is configured/allowed for the business
        if (types.length === 1) {
          if (types[0] === 'pickup') {
            setStep(5.1);
          } else {
            setStep(4.1);
          }
        } else {
          setStep(4);
        }
      }
      return;
    }

    if (step === 4) {
      if (fulfillmentType.includes('shipping')) {
        setStep(4.1);
      } else if (fulfillmentType.includes('pickup')) {
        setStep(5.1);
      } else {
        setStep(7.5);
      }
      return;
    }

    // Path: Shipping Options -> Delivery Pricing
    if (step === 4.1) {
      setStep(4.2);
      return;
    }

    if (step === 4.2) {
      if (shippingMethod === 'shipstation') {
        setStep(5.5);
      } else if (fulfillmentType.includes('pickup')) {
        setStep(5.1);
      } else {
        setStep(7.5);
      }
      return;
    }

    if (step === 5.5) {
      setStep(6);
      return;
    }

    if (step === 6) {
      setStep(7);
      return;
    }

    if (step === 5 || step === 7) {

      if (fulfillmentType.includes('pickup')) {

        setStep(5.1);

      } else {

        setStep(7.5);

      }

      return;

    }

    if (step === 5.1) {
      setStep(7.5);
      return;
    }

    if (step === 7.5) {
      setStep(8);
      return;
    }

    setStep((prev) => prev + 1);
  };

  const prevStep = () => {

    if (step === 8) {

      setStep(7.5);

      return;

    }



    if (step === 7.5) {

      if (formData.product_type !== 'physical') return setStep(3);

      if (fulfillmentType.includes('pickup')) return setStep(5.1);

      if (fulfillmentType.includes('shipping')) {

        if (shippingMethod === 'shipstation') return setStep(7);

        return setStep(5);

      }

      return setStep(3);

    }



    if (step === 7) return setStep(6);

    if (step === 6) return setStep(5.5);

    if (step === 5.5) return setStep(4.2);



    if (step === 4.1 || step === 5.1) {
      const business = userListings?.data?.find((b: any) => b.id === formData.businessId);
      const modes = (business as any)?.sellingModes || (business as any)?.productSellerProfile?.sellingModes || [];
      const types: ('shipping' | 'pickup')[] = [];
      if (modes.includes('pickup') || modes.includes('inStorePickup') || modes.includes('in_store_pickup')) types.push('pickup');
      if (modes.includes('uk_shipping') || modes.includes('local_delivery') || modes.includes('nationalShipping') || modes.includes('localDelivery')) types.push('shipping');
      
      if (types.length === 1) {
        return setStep(3);
      }
      return setStep(4);
    }

    if (step === 4.2) return setStep(4.1);

    if (step === 5) return setStep(4.2);

    setStep((prev) => prev - 1);

  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return <Step1BasicInfo formData={formData} updateFormData={updateFormData} onNext={nextStep} onCancel={() => router.push('/dashboard/store/products')} errors={errors} />;
      case 2:
        return <Step2MediaContent formData={formData} updateFormData={updateFormData} onNext={nextStep} onBack={prevStep} onSaveDraft={handleSaveDraft} errors={errors} />;
      case 3:
        return <Step3PricingInventory formData={formData} updateFormData={updateFormData} onNext={nextStep} onBack={prevStep} errors={errors} />;
      case 4:
        return (
          <Step4aFulfillmentSelection
            initialSelected={fulfillmentType}
            allowedMethods={fulfillmentType}
            onSelect={(types: ('shipping' | 'pickup')[]) => {
              setFulfillmentType(types);
              if (types.includes('shipping')) {
                setStep(4.1);
              } else if (types.includes('pickup')) {
                setStep(5.1);
              } else {
                setStep(7.5);
              }
            }}
            onBack={prevStep}
          />
        );
      case 4.1:
        return (
          <Step4ShippingOptions
            onSelectOption={(opt: 'existing' | 'shipstation') => {
              setShippingMethod(opt);
              nextStep();
            }}
            onSkip={() => {
              // Carrier integrations are optional; continue with manual
              // delivery pricing so products can still be published.
              setShippingMethod('existing');
              setStep(4.2);
            }}
            onBack={prevStep}
          />
        );
      case 4.2:
        return <Step4bDeliveryPricing formData={formData} updateFormData={updateFormData} onNext={nextStep} onBack={prevStep} errors={errors} />;
      case 5:
        return <Step5SelectCarrier onBack={prevStep} onNext={nextStep} />;
      case 5.1:
        return <Step5aPickupConfiguration formData={formData} updateFormData={updateFormData} onBack={prevStep} onNext={nextStep} />
      case 5.5:
        return <Step5bConnectShipStation onBack={prevStep} onNext={nextStep} />;
      case 6:
        return <Step6ShipStationConfig onBack={prevStep} onNext={nextStep} />;
      case 7:
        return <Step7ServiceMapping onBack={prevStep} onFinish={() => setStep(7.5)} />;
      case 7.5:
        return <Step7Partnership formData={formData} updateFormData={updateFormData} onNext={nextStep} onBack={prevStep} />;
      case 8:
        return <Step8Finalize formData={formData} updateFormData={updateFormData} onBack={prevStep} onPublish={handlePublish} onSaveDraft={handleSaveDraft} isPending={isPending} submitError={submitError} />
      default:
        return <div>Unknown Step</div>;
    }
  };

  if (isPublished) {
    return (
      <ProductStatusModal
        isOpen={true}
        onClose={() => {
          setIsPublished(false);
          router.push('/dashboard/store/products');
        }}
        type="success"
        title="Product Added Successfully!"
        message={`${formData.productName} is now live and ready for customers.`}
        primaryAction={isHybridFlow ? {
          label: "Next: Add a Service",
          icon: <Plus size={16} />,
          onClick: () => {
            localStorage.removeItem('hybridSkippedProducts');
            setIsPublished(false);
            router.push('/dashboard/services/add-service?fromOnboarding=true&hybridFlow=true');
          }
        } : {
          label: "Add Another Product",
          icon: <Plus size={16} />,
          onClick: () => {
            setIsPublished(false);
            setCreatedProductId(null);
            setStep(1);
          }
        }}
        secondaryAction={{
          label: "View Product",
          icon: <Eye size={16} />,
          onClick: () => {
            if (createdProductId) {
              router.push(`/products/${createdProductId}`);
            } else {
              router.push('/dashboard/store/products');
            }
          }
        }}
        dashboardAction={{
          label: "Go to Dashboard",
          onClick: () => router.push('/dashboard/store/products')
        }}
      />
    );
  }

  return (
    <RequireCapability resource="products" checkLimit>
    <div className="min-h-screen bg-gray-50 dark:bg-[#1c140d] p-4 md:p-8 transition-colors duration-300">
      <div className="max-w-7xl mx-auto">{renderStep()}</div>
    </div>
    </RequireCapability>
  );
}