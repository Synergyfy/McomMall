'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  useGetShippingAddresses,
  useAddShippingAddress,
  useSetMainShippingAddress,
} from '@/service/shipping/hook';
import { ShippingAddress } from '@/service/shipping/types';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, Plus } from 'lucide-react';

interface ShippingDetailsFormProps {
  onAddressChange?: (address: ShippingAddress | null) => void;
}

interface Errors {
  recipientName?: string;
  phoneNumber?: string;
  addressLine1?: string;
  city?: string;
  postcode?: string;
}

type ViewMode = 'summary' | 'list' | 'form';

const EMPTY_ADDRESS_FORM = {
  addressName: 'Home',
  recipientName: '',
  phoneNumber: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  postcode: '',
  country: 'United Kingdom',
  state: '',
  isMain: false,
};

function extractErrorMessage(error: any, fallback: string): string {
  const message =
    error?.response?.data?.message || error?.message || fallback;
  return Array.isArray(message) ? message.join(', ') : String(message);
}

export default function ShippingDetailsForm({
  onAddressChange,
}: ShippingDetailsFormProps) {
  const {
    data: addressData,
    isLoading: isAddressesLoading,
    isError: isAddressesError,
    refetch,
  } = useGetShippingAddresses(1, 100);
  const { mutateAsync: addAddressAsync, isPending: isAdding } =
    useAddShippingAddress();
  const { mutateAsync: setMainAddressAsync, isPending: isSettingMain } =
    useSetMainShippingAddress();
  const addresses = useMemo(() => addressData?.data || [], [addressData]);

  const [viewMode, setViewMode] = useState<ViewMode>('summary');
  const [selectedAddress, setSelectedAddress] = useState<ShippingAddress | null>(
    null,
  );
  const [initialized, setInitialized] = useState(false);
  const [shippingDetails, setShippingDetails] = useState(EMPTY_ADDRESS_FORM);
  const [errors, setErrors] = useState<Errors>({});

  // Pick the saved default address once the address book has loaded. While it
  // is loading we keep the card in a loading state instead of flashing the
  // empty new-address form.
  useEffect(() => {
    if (isAddressesLoading || isAddressesError || initialized) return;
    if (addresses.length > 0) {
      const preferred =
        addresses.find((addr) => addr.isMain) || addresses[0];
      setSelectedAddress(preferred);
      setViewMode('summary');
    } else {
      setSelectedAddress(null);
      setViewMode('form');
    }
    setInitialized(true);
  }, [
    addresses,
    isAddressesLoading,
    isAddressesError,
    initialized,
  ]);

  useEffect(() => {
    onAddressChange?.(selectedAddress);
  }, [selectedAddress, onAddressChange]);

  const populateFormFromAddress = useCallback((address: ShippingAddress) => {
    setShippingDetails({
      addressName: address.addressName || 'Home',
      recipientName: address.recipientName || '',
      phoneNumber: address.phoneNumber || '',
      addressLine1: address.addressLine1 || '',
      addressLine2: address.addressLine2 || '',
      city: address.city || '',
      postcode: address.postalCode || '',
      country: address.country || 'United Kingdom',
      state: address.state || address.city || '',
      isMain: Boolean(address.isMain),
    });
    setErrors({});
  }, []);

  const handleSelectAddress = (address: ShippingAddress) => {
    setSelectedAddress(address);
    populateFormFromAddress(address);
    setViewMode('summary');
  };

  const openNewAddressForm = () => {
    setShippingDetails({
      ...EMPTY_ADDRESS_FORM,
      // The first saved address is always the default.
      isMain: addresses.length === 0,
    });
    setErrors({});
    setViewMode('form');
  };

  const handleSetMainAddress = async (
    e: React.MouseEvent,
    address: ShippingAddress,
  ) => {
    e.stopPropagation();
    try {
      const updated = await setMainAddressAsync(address.id);
      setSelectedAddress(updated);
      populateFormFromAddress(updated);
      await refetch();
      toast.success('Default address updated');
    } catch (error) {
      console.error('Failed to update default address', error);
      toast.error(
        extractErrorMessage(error, 'Failed to update default address'),
      );
    }
  };

  const validate = () => {
    const newErrors: Errors = {};
    if (!shippingDetails.recipientName.trim()) {
      newErrors.recipientName = 'Recipient name is required.';
    }
    if (!shippingDetails.phoneNumber.trim()) {
      newErrors.phoneNumber = 'Phone number is required.';
    } else if (!/^[+0-9()\-\s]{7,}$/.test(shippingDetails.phoneNumber.trim())) {
      newErrors.phoneNumber = 'Enter a valid phone number.';
    }
    if (!shippingDetails.addressLine1.trim()) {
      newErrors.addressLine1 = 'Address line 1 is required.';
    }
    if (!shippingDetails.city.trim()) {
      newErrors.city = 'City/Town is required.';
    }
    if (!shippingDetails.postcode.trim()) {
      newErrors.postcode = 'Postcode is required.';
    } else if (
      !/^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$/i.test(
        shippingDetails.postcode.trim(),
      )
    ) {
      newErrors.postcode = 'Invalid UK postcode format.';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { id, value } = e.target;
    setShippingDetails((prevDetails) => ({
      ...prevDetails,
      [id]: value,
    }));
  };

  const handleSaveNewAddress = async () => {
    if (!validate()) return;

    try {
      const city = shippingDetails.city.trim();
      const newAddress = await addAddressAsync({
        addressName: shippingDetails.addressName || 'Home',
        recipientName: shippingDetails.recipientName.trim(),
        phoneNumber: shippingDetails.phoneNumber.trim(),
        addressLine1: shippingDetails.addressLine1.trim(),
        addressLine2: shippingDetails.addressLine2.trim() || undefined,
        city,
        state: city,
        country: shippingDetails.country,
        postalCode: shippingDetails.postcode.trim(),
        // The first address is automatically the default; additional
        // addresses only become the default when the shopper opts in.
        isMain:
          addresses.length === 0 ? true : Boolean(shippingDetails.isMain),
      });

      setSelectedAddress(newAddress);
      await refetch();
      setViewMode('summary');
      populateFormFromAddress(newAddress);
      toast.success('Address saved and selected for this order');
    } catch (error) {
      console.error('Failed to add address', error);
      toast.error(extractErrorMessage(error, 'Failed to save address'));
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-lg p-6 lg:p-8 mb-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Shipping Details</h2>
        {viewMode === 'summary' && selectedAddress && (
          <Button
            type="button"
            variant="ghost"
            className="text-orange-600 hover:text-orange-700 hover:bg-orange-50"
            onClick={() => setViewMode('list')}
          >
            Change Address
          </Button>
        )}
      </div>

      {(isAddressesLoading && !initialized) ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-gray-100 bg-gray-50 px-4 py-8 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading your saved addresses...
        </div>
      ) : isAddressesError && !initialized ? (
        <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-6 text-center">
          <p className="text-sm text-red-700">
            We couldn&apos;t load your saved addresses.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => refetch()}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {/* VIEW 1: SUMMARY CARD */}
      {viewMode === 'summary' && selectedAddress && (
        <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 text-green-600 mt-1 flex-shrink-0" />
          <div>
            <p className="font-bold text-gray-900">
              {selectedAddress.recipientName}
            </p>
            <p className="text-gray-600 text-sm mt-1">
              {selectedAddress.addressLine1}
              {selectedAddress.addressLine2
                ? `, ${selectedAddress.addressLine2}`
                : ''}
              , {selectedAddress.city}
            </p>
            <p className="text-gray-600 text-sm">
              {selectedAddress.postalCode}
            </p>
            <p className="text-gray-500 text-xs mt-2 uppercase font-semibold tracking-wider">
              {selectedAddress.country}
            </p>
          </div>
        </div>
      )}

      {/* VIEW 2: LIST SELECTION */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`border rounded-xl p-4 cursor-pointer transition-all flex items-start gap-3 ${
                selectedAddress?.id === addr.id
                  ? 'border-orange-500 bg-orange-50 ring-1 ring-orange-500'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
              onClick={() => handleSelectAddress(addr)}
            >
              <div
                className={`w-4 h-4 rounded-full border mt-1 flex items-center justify-center ${
                  selectedAddress?.id === addr.id
                    ? 'border-orange-500'
                    : 'border-gray-400'
                }`}
              >
                {selectedAddress?.id === addr.id && (
                  <div className="w-2 h-2 rounded-full bg-orange-500" />
                )}
              </div>
              <div className="flex-1">
                <p className="font-bold text-gray-900">
                  {addr.recipientName}{' '}
                  {addr.isMain && (
                    <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded ml-2 font-normal">
                      Default
                    </span>
                  )}
                </p>
                <p className="text-gray-600 text-sm mt-1">
                  {addr.addressLine1}, {addr.city}, {addr.postalCode}
                </p>
                {!addr.isMain && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 h-8 text-xs"
                    disabled={isSettingMain}
                    onClick={(e) => handleSetMainAddress(e, addr)}
                  >
                    Set as default
                  </Button>
                )}
              </div>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            className="w-full border-dashed border-gray-300 hover:border-orange-500 hover:text-orange-500 h-12"
            onClick={openNewAddressForm}
          >
            <Plus className="w-4 h-4 mr-2" /> Add New Address
          </Button>
        </div>
      )}

      {/* VIEW 3: ADD NEW FORM */}
      {viewMode === 'form' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-top-4 duration-300">
          <div>
            <Label htmlFor="recipientName">Recipient Name</Label>
            <Input
              id="recipientName"
              placeholder="e.g., John Doe"
              value={shippingDetails.recipientName}
              onChange={handleChange}
              autoComplete="name"
              required
            />
            {errors.recipientName && (
              <p className="text-red-500 text-sm mt-1">
                {errors.recipientName}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="phoneNumber">Phone Number</Label>
            <Input
              id="phoneNumber"
              type="tel"
              placeholder="e.g., +44 7700 900000"
              value={shippingDetails.phoneNumber}
              onChange={handleChange}
              autoComplete="tel"
              required
            />
            {errors.phoneNumber && (
              <p className="text-red-500 text-sm mt-1">{errors.phoneNumber}</p>
            )}
          </div>
          <div>
            <Label htmlFor="addressLine1">Address Line 1</Label>
            <Input
              id="addressLine1"
              placeholder="e.g., 123 Main Street"
              value={shippingDetails.addressLine1}
              onChange={handleChange}
              autoComplete="street-address"
              required
            />
            {errors.addressLine1 && (
              <p className="text-red-500 text-sm mt-1">
                {errors.addressLine1}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="addressLine2">Address Line 2 (Optional)</Label>
            <Input
              id="addressLine2"
              placeholder="e.g., Apartment 4B"
              value={shippingDetails.addressLine2}
              onChange={handleChange}
              autoComplete="address-line2"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <Label htmlFor="city">City/Town</Label>
              <Input
                id="city"
                placeholder="e.g., London"
                value={shippingDetails.city}
                onChange={handleChange}
                autoComplete="address-level2"
                required
              />
              {errors.city && (
                <p className="text-red-500 text-sm mt-1">{errors.city}</p>
              )}
            </div>
            <div>
              <Label htmlFor="postcode">Postcode</Label>
              <Input
                id="postcode"
                placeholder="e.g., SW1A 0AA"
                value={shippingDetails.postcode}
                onChange={handleChange}
                autoComplete="postal-code"
                required
              />
              {errors.postcode && (
                <p className="text-red-500 text-sm mt-1">{errors.postcode}</p>
              )}
            </div>
          </div>
          <div>
            <Label htmlFor="country">Country</Label>
            <select
              id="country"
              value={shippingDetails.country}
              onChange={handleChange}
              className="w-full p-2 border rounded-md bg-white text-sm"
              autoComplete="country"
            >
              <option value="United Kingdom">United Kingdom</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="isMain"
              checked={
                addresses.length === 0 ? true : Boolean(shippingDetails.isMain)
              }
              disabled={addresses.length === 0}
              onCheckedChange={(checked) =>
                setShippingDetails((prev) => ({
                  ...prev,
                  isMain: checked === true,
                }))
              }
            />
            <Label htmlFor="isMain" className="cursor-pointer">
              {addresses.length === 0
                ? 'This will be your default address'
                : 'Set as default address'}
            </Label>
          </div>

          <div className="flex gap-4 pt-2">
            {addresses.length > 0 && (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setViewMode('list')}
              >
                Cancel
              </Button>
            )}
            <Button
              type="button"
              className="flex-1 bg-orange-600 hover:bg-orange-700"
              onClick={handleSaveNewAddress}
              disabled={isAdding}
            >
              {isAdding ? 'Saving...' : 'Save & Use This Address'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
