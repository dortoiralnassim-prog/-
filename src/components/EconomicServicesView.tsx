import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShoppingBag, Coffee, Wifi, Bath, Package, Plus, Trash2, Edit3, 
  Search, Check, AlertTriangle, RefreshCw, Printer, DollarSign, 
  Clock, UserCheck, Shield, ChevronRight, BarChart3, Filter,
  Sparkles, AlertCircle, ArrowUpRight, ArrowDownRight, Tag, CheckCircle2,
  X, Play, RotateCcw, Wrench, CheckCircle, HelpCircle
} from 'lucide-react';
import { 
  ServiceItem, ServiceFacilityUnit, ServiceOrder, ServiceOrderItem, 
  Guest, FinanceTransaction, HotelSettings 
} from '../types';
import { generateId, getLocalDateString } from '../utils';
import PrintableReceipt from './PrintableReceipt';

interface EconomicServicesViewProps {
  serviceItems: ServiceItem[];
  onUpdateServiceItems: (items: ServiceItem[]) => void;
  serviceFacilities: ServiceFacilityUnit[];
  onUpdateServiceFacilities: (facilities: ServiceFacilityUnit[]) => void;
  serviceOrders: ServiceOrder[];
  onAddServiceOrder: (
    order: ServiceOrder, 
    guestToUpdate?: { 
      guestId: string; 
      charge?: { id: string; name: string; amount: number; quantity: number; date: string; category?: string };
      charges?: { id: string; name: string; amount: number; quantity: number; date: string; category?: string }[];
    }
  ) => void;
  guests: Guest[];
  onRecordFinanceIncome?: (transaction: FinanceTransaction) => void;
  hotelSettings: HotelSettings;
  currentUsername: string;
}

export default function EconomicServicesView({
  serviceItems,
  onUpdateServiceItems,
  serviceFacilities,
  onUpdateServiceFacilities,
  serviceOrders,
  onAddServiceOrder,
  guests,
  onRecordFinanceIncome,
  hotelSettings,
  currentUsername
}: EconomicServicesViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'pos' | 'inventory' | 'reports'>('pos');
  
  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected variant state per item (itemId -> variantId)
  const [selectedVariantMap, setSelectedVariantMap] = useState<Record<string, string>>({});

  // POS Cart State
  const [cart, setCart] = useState<Array<{
    item: ServiceItem;
    selectedVariantId?: string;
    variantName?: string;
    unitPrice: number;
    quantity: number;
  }>>([]);

  const [selectedGuestId, setSelectedGuestId] = useState<string>('direct_cash');
  const [paymentMethod, setPaymentMethod] = useState<'added_to_room_tab' | 'paid_cash'>('paid_cash');
  const [orderNotes, setOrderNotes] = useState<string>('');

  // Modals & Feedback Toasts
  const [orderSuccessMessage, setOrderSuccessMessage] = useState<string | null>(null);
  const [printingOrder, setPrintingOrder] = useState<ServiceOrder | null>(null);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ServiceItem | null>(null);
  const [restockItem, setRestockItem] = useState<{ item: ServiceItem; addQuantity: number } | null>(null);
  const [facilityStartModal, setFacilityStartModal] = useState<ServiceFacilityUnit | null>(null);

  // Dynamic categories helper
  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    cats.add('snacks_beverages');
    cats.add('wifi');
    cats.add('other');
    serviceItems.forEach(item => {
      if (item.category && item.category !== 'shower' && item.category !== 'fridge') {
        cats.add(item.category);
      }
    });
    return Array.from(cats);
  }, [serviceItems]);

  const getCategoryLabel = (cat: string) => {
    if (cat === 'snacks_beverages') return 'مأكولات ومشروبات';
    if (cat === 'wifi') return 'واي فاي';
    if (cat === 'other') return 'خدمات أخرى';
    return cat;
  };

  // Form states for adding/editing item
  const [isCustomCategoryMode, setIsCustomCategoryMode] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState('');

  const [itemForm, setItemForm] = useState<{
    nameAr: string;
    nameEn: string;
    category: string;
    price: number;
    costPrice: number;
    stockQuantity: number;
    trackInventory: boolean;
    minStockAlert: number;
    unit: string;
    description: string;
  }>({
    nameAr: '',
    nameEn: '',
    category: 'snacks_beverages',
    price: 100,
    costPrice: 50,
    stockQuantity: 50,
    trackInventory: true,
    minStockAlert: 10,
    unit: 'قطعة',
    description: ''
  });

  // Filter active occupants for POS dropdown
  const activeGuests = useMemo(() => {
    return guests.filter(g => !g.checkoutConfirmed);
  }, [guests]);

  // Selected Guest object
  const selectedGuest = useMemo(() => {
    if (selectedGuestId === 'direct_cash') return null;
    return activeGuests.find(g => g.id === selectedGuestId) || null;
  }, [selectedGuestId, activeGuests]);

  // Filtered Service Items (Excluding showers since showers are managed as hostel room facilities)
  const filteredItems = useMemo(() => {
    return serviceItems.filter(item => {
      if (item.category === ('shower' as any) || item.category === ('fridge' as any)) return false;
      const matchCat = selectedCategory === 'all' || item.category === selectedCategory;
      const matchSearch = !searchQuery || 
        item.nameAr.toLowerCase().includes(searchQuery.toLowerCase()) || 
        (item.nameEn && item.nameEn.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchCat && matchSearch && item.isAvailable;
    });
  }, [serviceItems, selectedCategory, searchQuery]);

  // Cart total amount calculation
  const cartTotal = useMemo(() => {
    return cart.reduce((sum, c) => sum + (c.unitPrice * c.quantity), 0);
  }, [cart]);

  // Inventory stats
  const inventoryStats = useMemo(() => {
    const totalItems = serviceItems.length;
    const lowStockCount = serviceItems.filter(i => i.trackInventory && (i.stockQuantity || 0) <= (i.minStockAlert || 10)).length;
    const totalInventoryValue = serviceItems.reduce((sum, i) => sum + ((i.stockQuantity || 0) * (i.price || 0)), 0);
    const totalCostValue = serviceItems.reduce((sum, i) => sum + ((i.stockQuantity || 0) * (i.costPrice || 0)), 0);
    return { totalItems, lowStockCount, totalInventoryValue, totalCostValue };
  }, [serviceItems]);

  // Revenue & Profit Stats
  const revenueStats = useMemo(() => {
    const todayStr = getLocalDateString();
    const todayOrders = serviceOrders.filter(o => o.date === todayStr);
    const totalRevenueToday = todayOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalRevenueAll = serviceOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalOrdersCount = serviceOrders.length;

    // Estimate profit
    let totalCostEst = 0;
    serviceOrders.forEach(ord => {
      ord.items.forEach(it => {
        const catalogItem = serviceItems.find(si => si.id === it.itemId);
        const costPrice = catalogItem?.costPrice || (it.unitPrice * 0.5);
        totalCostEst += costPrice * it.quantity;
      });
    });

    const estimatedProfit = Math.max(0, totalRevenueAll - totalCostEst);

    return { totalRevenueToday, totalRevenueAll, totalOrdersCount, estimatedProfit };
  }, [serviceOrders, serviceItems]);

  // Variant selection handler
  const handleSelectVariant = (itemId: string, variantId: string) => {
    setSelectedVariantMap(prev => ({
      ...prev,
      [itemId]: variantId
    }));
  };

  // Map to store desired quantity per product card before adding to cart
  const [itemQuantityMap, setItemQuantityMap] = useState<Record<string, number>>({});

  const getItemCardQty = (itemId: string): number => {
    return itemQuantityMap[itemId] !== undefined ? itemQuantityMap[itemId] : 1;
  };

  const setItemCardQty = (itemId: string, qty: number) => {
    const cleanQty = Math.max(1, Math.floor(isNaN(qty) ? 1 : qty));
    setItemQuantityMap(prev => ({
      ...prev,
      [itemId]: cleanQty
    }));
  };

  // Add Item to Cart (Supports explicit quantity)
  const handleAddToCart = (item: ServiceItem, quantityToAdd?: number) => {
    const qtyToAdd = Math.max(1, Math.floor(isNaN(quantityToAdd!) ? (getItemCardQty(item.id) || 1) : quantityToAdd!));
    const selectedVarId = selectedVariantMap[item.id];
    let price = item.price;
    let variantName = undefined;

    if (selectedVarId && item.variants) {
      const v = item.variants.find(varItem => varItem.id === selectedVarId);
      if (v) {
        price = v.price;
        variantName = v.name;
      }
    }

    // Check inventory stock limits
    const currentInCart = cart.find(c => c.item.id === item.id && c.selectedVariantId === selectedVarId)?.quantity || 0;
    const requestedTotal = currentInCart + qtyToAdd;

    if (item.trackInventory && (item.stockQuantity || 0) < requestedTotal) {
      alert(`عذراً، الكمية غير متوفرة بالكامل بالمخزون (${item.stockQuantity || 0} متوفر فقط، وفي السلة حالياً ${currentInCart}).`);
      return;
    }

    setCart(prev => {
      const existingIdx = prev.findIndex(c => c.item.id === item.id && c.selectedVariantId === selectedVarId);
      if (existingIdx > -1) {
        return prev.map((c, i) => i === existingIdx ? { ...c, quantity: c.quantity + qtyToAdd } : c);
      } else {
        return [...prev, {
          item,
          selectedVariantId: selectedVarId,
          variantName,
          unitPrice: price,
          quantity: qtyToAdd
        }];
      }
    });

    // Reset product card quantity back to 1
    setItemCardQty(item.id, 1);
  };

  const handleSetCartQuantity = (index: number, newQty: number) => {
    const qty = Math.max(1, Math.floor(isNaN(newQty) ? 1 : newQty));
    setCart(prev => {
      if (index < 0 || index >= prev.length) return prev;
      const item = prev[index].item;
      if (item.trackInventory && (item.stockQuantity || 0) < qty) {
        alert(`لا توجد كمية كافية بالمخزون. الكمية المتاحة حالياً هي: ${item.stockQuantity}`);
        const safeQty = Math.max(1, item.stockQuantity || 1);
        return prev.map((c, i) => i === index ? { ...c, quantity: safeQty } : c);
      }
      return prev.map((c, i) => i === index ? { ...c, quantity: qty } : c);
    });
  };

  const handleUpdateCartQuantity = (index: number, delta: number) => {
    setCart(prev => {
      if (index < 0 || index >= prev.length) return prev;
      const currentQty = prev[index].quantity;
      const newQty = currentQty + delta;
      if (newQty <= 0) {
        return prev.filter((_, i) => i !== index);
      }
      const item = prev[index].item;
      if (delta > 0 && item.trackInventory && (item.stockQuantity || 0) < newQty) {
        alert(`لا توجد كمية كافية بالمخزون. المتاح حالياً: ${item.stockQuantity}`);
        return prev;
      }
      return prev.map((c, i) => i === index ? { ...c, quantity: newQty } : c);
    });
  };

  // Confirm and Submit Order
  const handleCheckoutOrder = () => {
    if (cart.length === 0) {
      alert('السلة فارغة. يرجى اختيار بعض المنتجات أو الخدمات أولاً.');
      return;
    }

    const todayStr = getLocalDateString();
    const orderId = `ORD-${Date.now().toString().slice(-6)}`;

    const orderItems: ServiceOrderItem[] = cart.map(c => ({
      itemId: c.item.id,
      itemName: c.item.nameAr,
      variantName: c.variantName,
      category: c.item.category,
      quantity: c.quantity,
      unitPrice: c.unitPrice,
      totalPrice: c.unitPrice * c.quantity
    }));

    const newOrder: ServiceOrder = {
      id: orderId,
      guestId: selectedGuest ? selectedGuest.id : undefined,
      roomNumber: selectedGuest ? selectedGuest.roomNumber : undefined,
      guestName: selectedGuest ? `${selectedGuest.firstNameAr} ${selectedGuest.lastNameAr}` : 'زائر مباشر (دفع نقدي)',
      items: orderItems,
      totalAmount: cartTotal,
      paymentMethod: selectedGuest ? paymentMethod : 'paid_cash',
      paymentStatus: (paymentMethod === 'paid_cash' || !selectedGuest) ? 'paid' : 'pending',
      timestamp: Date.now(),
      date: todayStr,
      recordedBy: currentUsername,
      notes: orderNotes
    };

    // 1. Decrement stock inventory for tracked items
    const updatedCatalog = serviceItems.map(si => {
      const cartMatches = cart.filter(c => c.item.id === si.id);
      if (cartMatches.length > 0 && si.trackInventory) {
        const totalPurchasedQty = cartMatches.reduce((a, b) => a + b.quantity, 0);
        const newStock = Math.max(0, (si.stockQuantity || 0) - totalPurchasedQty);
        return { ...si, stockQuantity: newStock };
      }
      return si;
    });
    onUpdateServiceItems(updatedCatalog);

    // 2. Prepare Guest charge if added to room tab (Itemized charges)
    let guestUpdatePayload = undefined;
    if (selectedGuest && paymentMethod === 'added_to_room_tab') {
      const itemizedCharges = cart.map(c => ({
        id: generateId(),
        name: `خدمات اقتصادية: ${c.item.nameAr}${c.variantName ? ` (${c.variantName})` : ''}`,
        amount: c.unitPrice,
        quantity: c.quantity,
        date: todayStr,
        category: 'economic_services'
      }));

      guestUpdatePayload = {
        guestId: selectedGuest.id,
        charges: itemizedCharges
      };
    }

    // 3. Record cash income in accounting if paid cash directly
    if ((paymentMethod === 'paid_cash' || !selectedGuest) && onRecordFinanceIncome) {
      const itemsSummary = cart.map(c => `${c.item.nameAr} (${c.quantity})`).join(' + ');
      const transaction: FinanceTransaction = {
        id: generateId(),
        type: 'income',
        category: 'خدمات ومبيعات',
        amount: cartTotal,
        date: todayStr,
        description: `مبيعات اقتصادية #${orderId}: ${itemsSummary} - النزيل: ${newOrder.guestName}`,
        paymentMethod: 'نقدي',
        recordedBy: currentUsername,
        timestamp: Date.now()
      };
      onRecordFinanceIncome(transaction);
    }

    // 4. Dispatch Order to parent state
    onAddServiceOrder(newOrder, guestUpdatePayload);

    // 5. Reset Cart and state
    setCart([]);
    setOrderNotes('');
    const targetName = selectedGuest ? `غرفة ${selectedGuest.roomNumber} (${selectedGuest.firstNameAr} ${selectedGuest.lastNameAr})` : 'زائر مباشر';
    const payText = paymentMethod === 'added_to_room_tab' ? 'وإدراجها في حساب الغرفة' : 'وتسجيل التسديد النقدي';
    setOrderSuccessMessage(`تم تسديد وتسجيل طلب الخدمة #${orderId} بقيمة ${cartTotal} د.ج لـ ${targetName} ${payText} بنجاح!`);

    setTimeout(() => {
      setOrderSuccessMessage(null);
    }, 6000);
  };

  // Restock Item Handler
  const handleConfirmRestock = () => {
    if (!restockItem || restockItem.addQuantity <= 0) return;
    const updated = serviceItems.map(item => {
      if (item.id === restockItem.item.id) {
        return {
          ...item,
          stockQuantity: (item.stockQuantity || 0) + Number(restockItem.addQuantity)
        };
      }
      return item;
    });
    onUpdateServiceItems(updated);
    setRestockItem(null);
    setOrderSuccessMessage(`تمت إضافة ${restockItem.addQuantity} وحدة إلى مخزون "${restockItem.item.nameAr}" بنجاح.`);
    setTimeout(() => setOrderSuccessMessage(null), 4000);
  };

  // Delete Catalog Item Handler
  const handleDeleteItem = (itemId: string, itemName: string) => {
    if (window.confirm(`هل أنت تأكد من رغبتك في حذف الصنف "${itemName}" من المخزون بشكل نهائي؟`)) {
      const updated = serviceItems.filter(i => i.id !== itemId);
      onUpdateServiceItems(updated);
      setOrderSuccessMessage(`تم حذف الصنف "${itemName}" بنجاح.`);
      setTimeout(() => setOrderSuccessMessage(null), 4000);
    }
  };

  // Add or Edit Catalog Item
  const handleSaveItemForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.nameAr.trim()) {
      alert('يرجى كتابة اسم الخدمة أو المنتج باللغة العربية.');
      return;
    }

    const finalCategory = isCustomCategoryMode 
      ? (customCategoryInput.trim() || 'خدمات أخرى') 
      : itemForm.category;

    if (editingItem) {
      const updated = serviceItems.map(i => {
        if (i.id === editingItem.id) {
          return {
            ...i,
            ...itemForm,
            category: finalCategory,
            price: Number(itemForm.price),
            costPrice: Number(itemForm.costPrice),
            stockQuantity: Number(itemForm.stockQuantity),
            minStockAlert: Number(itemForm.minStockAlert)
          };
        }
        return i;
      });
      onUpdateServiceItems(updated);
      setOrderSuccessMessage('تم تحديث بيانات الخدمة/المنتج بنجاح.');
    } else {
      const newItem: ServiceItem = {
        id: `srv-${generateId()}`,
        ...itemForm,
        category: finalCategory,
        price: Number(itemForm.price),
        costPrice: Number(itemForm.costPrice),
        stockQuantity: Number(itemForm.stockQuantity),
        minStockAlert: Number(itemForm.minStockAlert),
        isAvailable: true
      };
      onUpdateServiceItems([newItem, ...serviceItems]);
      setOrderSuccessMessage('تمت إضافة الخدمة/المنتج الجديد لقائمة الخدمات الاقتصادية.');
    }

    setIsAddItemModalOpen(false);
    setEditingItem(null);
    setIsCustomCategoryMode(false);
    setCustomCategoryInput('');
    setTimeout(() => setOrderSuccessMessage(null), 4000);
  };

  // Facility Status Toggle
  const handleToggleFacilityStatus = (facilityId: string, nextStatus: 'available' | 'occupied' | 'cleaning' | 'maintenance') => {
    const updated = serviceFacilities.map(fac => {
      if (fac.id === facilityId) {
        return {
          ...fac,
          status: nextStatus,
          startTime: nextStatus === 'occupied' ? Date.now() : undefined,
          currentGuestId: nextStatus === 'available' ? undefined : fac.currentGuestId,
          currentGuestName: nextStatus === 'available' ? undefined : fac.currentGuestName,
          currentRoomNumber: nextStatus === 'available' ? undefined : fac.currentRoomNumber
        };
      }
      return fac;
    });
    onUpdateServiceFacilities(updated);
  };

  // Start Session on Facility
  const handleStartFacilitySession = (guestId: string, roomNumber: string, guestName: string) => {
    if (!facilityStartModal) return;
    const updated = serviceFacilities.map(fac => {
      if (fac.id === facilityStartModal.id) {
        return {
          ...fac,
          status: 'occupied' as const,
          startTime: Date.now(),
          currentGuestId: guestId,
          currentRoomNumber: roomNumber,
          currentGuestName: guestName
        };
      }
      return fac;
    });
    onUpdateServiceFacilities(updated);
    setOrderSuccessMessage(`تم تشغيل ${facilityStartModal.name} للنزيل (${guestName} - غرفة ${roomNumber}) بنجاح.`);
    setFacilityStartModal(null);
    setTimeout(() => setOrderSuccessMessage(null), 4000);
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 text-right font-sans pb-24" dir="rtl">
      
      {/* Top Banner & Title */}
      <div className="zellige-panel-header p-5 sm:p-6 rounded-3xl text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="relative z-10 space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="bg-emerald-400/20 text-emerald-300 text-[10px] font-black px-3 py-1 rounded-full border border-emerald-400/30 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>وحدة الخدمات الاقتصادية والمبيعات المباشرة</span>
            </span>
          </div>
          <h2 className="text-xl md:text-2xl font-black text-white flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-amber-400" />
            <span>إدارة الخدمات والمنتجات الاقتصادية</span>
          </h2>
        </div>

        {/* Header Action Badges */}
        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <div className="bg-slate-950/40 p-3 rounded-2xl border border-white/10 text-center">
            <span className="text-[9px] text-slate-300 font-bold block">مبيعات اليوم:</span>
            <span className="text-sm font-black text-emerald-400">{revenueStats.totalRevenueToday} د.ج</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setItemForm({
                nameAr: '',
                nameEn: '',
                category: 'snacks_beverages',
                price: 100,
                costPrice: 50,
                stockQuantity: 50,
                trackInventory: true,
                minStockAlert: 10,
                unit: 'قطعة',
                description: ''
              });
              setEditingItem(null);
              setIsAddItemModalOpen(true);
            }}
            className="px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg transition-all flex items-center gap-2 cursor-pointer hover:scale-102 active:scale-98"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة خدمة/صنف جديد</span>
          </button>
        </div>
      </div>

      {/* Success Banner Alert */}
      <AnimatePresence>
        {orderSuccessMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-black text-xs flex items-center justify-between gap-3 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>{orderSuccessMessage}</span>
            </div>
            <button 
              onClick={() => setOrderSuccessMessage(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('pos')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === 'pos'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>نقطة المبيعات والطلبات (POS)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('inventory')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === 'inventory'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>إدارة المخزون والأصناف</span>
            {inventoryStats.lowStockCount > 0 && (
              <span className="bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
                {inventoryStats.lowStockCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('reports')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === 'reports'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>تقارير المبيعات والسجل</span>
          </button>
        </div>

        <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 hidden lg:block px-3">
          عدد أصناف الخدمات: <span className="text-emerald-600 dark:text-emerald-400 font-black">{serviceItems.length}</span>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* SUB-TAB 1: POS & ORDERS (نقطة البيع وتسجيل الخدمات للنزلاء) */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Main Catalog Selection Area (2 cols) */}
          <div className="lg:col-span-2 space-y-4">
            
            {/* Search & Category Filter Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="ابحث عن مشروب، مأكولات، واي فاي..."
                    className="w-full pr-9 pl-3 py-2 text-xs font-extrabold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition-all ${
                      selectedCategory === 'all'
                        ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    الكل
                  </button>

                  {availableCategories.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition-all flex items-center gap-1 ${
                        selectedCategory === cat
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {cat === 'snacks_beverages' && <Coffee className="w-3.5 h-3.5" />}
                      {cat === 'wifi' && <Wifi className="w-3.5 h-3.5" />}
                      {cat !== 'snacks_beverages' && cat !== 'wifi' && <Package className="w-3.5 h-3.5" />}
                      <span>{getCategoryLabel(cat)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Products Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredItems.map(item => {
                const isOutOfStock = item.trackInventory && (item.stockQuantity || 0) <= 0;
                const isLowStock = item.trackInventory && (item.stockQuantity || 0) <= (item.minStockAlert || 10) && !isOutOfStock;
                const activeVariantId = selectedVariantMap[item.id];
                const activeVariant = item.variants?.find(v => v.id === activeVariantId);
                const displayPrice = activeVariant ? activeVariant.price : item.price;

                return (
                  <div
                    key={item.id}
                    className={`glass-panel p-4 rounded-2xl flex flex-col justify-between transition-all ${
                      isOutOfStock ? 'opacity-60 bg-slate-100 dark:bg-slate-900/50' : 'hover:border-amber-400'
                    }`}
                  >
                    <div className="space-y-2">
                      {/* Top Category Badge & Stock Alert */}
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[9px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                          item.category === 'wifi'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                            : item.category === 'snacks_beverages'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                              : 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
                        }`}>
                          {item.category === 'wifi' && <Wifi className="w-3 h-3" />}
                          {item.category === 'snacks_beverages' && <Coffee className="w-3 h-3" />}
                          {item.category !== 'wifi' && item.category !== 'snacks_beverages' && <Package className="w-3 h-3" />}
                          <span>{getCategoryLabel(item.category)}</span>
                        </span>

                        {item.trackInventory && (
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                            isOutOfStock
                              ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300'
                              : isLowStock
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 animate-pulse'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}>
                            {isOutOfStock ? 'غير متوفر' : `المخزون: ${item.stockQuantity} ${item.unit || ''}`}
                          </span>
                        )}
                      </div>

                      {/* Product Name */}
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center justify-between gap-1">
                          <span>{item.nameAr}</span>
                          {item.nameEn && <span className="text-[10px] text-slate-400 font-normal">{item.nameEn}</span>}
                        </h4>

                        {item.description && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold mt-1 leading-snug line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {/* Variants Picker Selection */}
                      {item.variants && item.variants.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                          <span className="text-[9.5px] font-black text-slate-400 block">اختر الحجم/النوع:</span>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => handleSelectVariant(item.id, '')}
                              className={`px-2 py-1 text-[10px] font-black rounded-lg transition-all border cursor-pointer ${
                                !activeVariantId
                                  ? 'bg-amber-500 text-slate-950 border-amber-600 font-black'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              الأساسي ({item.price} د.ج)
                            </button>
                            {item.variants.map(varItem => (
                              <button
                                key={varItem.id}
                                type="button"
                                onClick={() => handleSelectVariant(item.id, varItem.id)}
                                className={`px-2 py-1 text-[10px] font-black rounded-lg transition-all border cursor-pointer ${
                                  activeVariantId === varItem.id
                                    ? 'bg-amber-500 text-slate-950 border-amber-600 font-black'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {varItem.name} ({varItem.price} د.ج)
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Quantity Picker & Add Action */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[9px] text-slate-400 block font-bold">السعر للوحدة:</span>
                          <span className="text-sm font-black text-amber-600 dark:text-amber-400">
                            {displayPrice} <span className="text-[10px]">د.ج</span>
                          </span>
                        </div>

                        {/* Interactive Quantity Stepper for Card */}
                        {!isOutOfStock && (
                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={() => setItemCardQty(item.id, getItemCardQty(item.id) - 1)}
                              className="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white font-black text-xs flex items-center justify-center hover:bg-slate-200 shadow-xs cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="1"
                              value={getItemCardQty(item.id)}
                              onChange={(e) => setItemCardQty(item.id, parseInt(e.target.value, 10))}
                              className="w-10 text-center font-black text-xs text-slate-900 dark:text-white bg-transparent outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setItemCardQty(item.id, getItemCardQty(item.id) + 1)}
                              className="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white font-black text-xs flex items-center justify-center hover:bg-slate-200 shadow-xs cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Quick Quantity Presets */}
                      {!isOutOfStock && (
                        <div className="flex items-center justify-between gap-1 pt-1">
                          <span className="text-[9px] font-black text-slate-400">كميات سريعة:</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5, 10].map(q => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => setItemCardQty(item.id, q)}
                                className={`px-1.5 py-0.5 text-[9.5px] font-black rounded-md border transition-all cursor-pointer ${
                                  getItemCardQty(item.id) === q
                                    ? 'bg-amber-500 text-slate-950 border-amber-600 font-black'
                                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Action Button */}
                      <button
                        type="button"
                        onClick={() => handleAddToCart(item, getItemCardQty(item.id))}
                        disabled={isOutOfStock}
                        className={`w-full py-2 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                          isOutOfStock
                            ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-97'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {isOutOfStock 
                            ? 'غير متوفر' 
                            : `إضافة (${getItemCardQty(item.id)}) للسلة • ${displayPrice * getItemCardQty(item.id)} د.ج`}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredItems.length === 0 && (
                <div className="col-span-2 p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 space-y-2">
                  <Package className="w-8 h-8 text-amber-500 mx-auto opacity-50" />
                  <p className="text-xs font-black">لا توجد منتجات أو خدمات تطابق البحث الحالي.</p>
                </div>
              )}
            </div>
          </div>

          {/* POS Cart Sidebar (1 col) */}
          <div className="space-y-4">
            <div className="glass-panel p-5 rounded-3xl space-y-4 sticky top-4">
              
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-amber-500" />
                  <span>سلة طلبات الخدمات</span>
                </h3>
                <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-black px-2.5 py-0.5 rounded-full">
                  {cart.reduce((a, b) => a + b.quantity, 0)} عناصر
                </span>
              </div>

              {/* Target Guest or Walk-in Selector */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block">
                  1. تحديد المستفيد من الخدمة:
                </label>
                <select
                  value={selectedGuestId}
                  onChange={e => setSelectedGuestId(e.target.value)}
                  className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none"
                >
                  <option value="direct_cash">👤 زائر مباشر (بيع نقدي فوري)</option>
                  {activeGuests.map(g => (
                    <option key={g.id} value={g.id}>
                      🏨 غرفة {g.roomNumber} - النزيل: {g.firstNameAr} {g.lastNameAr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Mode Selector */}
              {selectedGuest && (
                <div className="space-y-1.5 bg-amber-50 dark:bg-amber-950/20 p-3 rounded-xl border border-amber-200 dark:border-amber-800/40">
                  <label className="text-[10px] font-black text-amber-800 dark:text-amber-300 block">
                    2. طريقة المحاسبة والتسديد:
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('added_to_room_tab')}
                      className={`p-2 text-[10px] font-black rounded-lg transition-all cursor-pointer border ${
                        paymentMethod === 'added_to_room_tab'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm font-black'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      تنزيل لحساب الغرفة
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('paid_cash')}
                      className={`p-2 text-[10px] font-black rounded-lg transition-all cursor-pointer border ${
                        paymentMethod === 'paid_cash'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm font-black'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      دفع نقدي فوري
                    </button>
                  </div>
                </div>
              )}

              {/* Cart Items List */}
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {cart.map((c, idx) => (
                  <div
                    key={`${c.item.id}-${c.selectedVariantId || 'no-var'}`}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <h5 className="text-xs font-black text-slate-900 dark:text-white">
                        {c.item.nameAr}
                        {c.variantName && <span className="text-[10px] text-amber-600 dark:text-amber-400 font-extrabold mr-1">({c.variantName})</span>}
                      </h5>
                      <span className="text-[10px] text-slate-500 font-extrabold block">
                        {c.unitPrice} د.ج × {c.quantity} = <span className="text-emerald-600 dark:text-emerald-400 font-black">{c.unitPrice * c.quantity} د.ج</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQuantity(idx, -1)}
                        className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white font-black text-xs flex items-center justify-center hover:bg-slate-300 cursor-pointer active:scale-95"
                        title="إنقاص الكمية بـ 1"
                      >
                        -
                      </button>

                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={c.quantity}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          handleSetCartQuantity(idx, isNaN(val) ? 1 : val);
                        }}
                        className="w-11 h-6 text-center text-xs font-black rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-amber-500"
                        title="أدخل الكمية المطلوبة مباشرة"
                      />

                      <button
                        type="button"
                        onClick={() => handleUpdateCartQuantity(idx, 1)}
                        className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white font-black text-xs flex items-center justify-center hover:bg-slate-300 cursor-pointer active:scale-95"
                        title="زيادة الكمية بـ 1"
                      >
                        +
                      </button>

                      <button
                        type="button"
                        onClick={() => handleUpdateCartQuantity(idx, -c.quantity)}
                        className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300 flex items-center justify-center hover:bg-rose-200 cursor-pointer active:scale-95 mr-1"
                        title="حذف من السلة"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}

                {cart.length === 0 && (
                  <div className="p-6 text-center text-slate-400 font-extrabold text-xs space-y-1">
                    <p>السلة فارغة حالياً.</p>
                    <p className="text-[10px]">انقر على الأزرار لإضافة الخدمات والمأكولات مباشرة للسلة.</p>
                  </div>
                )}
              </div>

              {/* Cart Summary & Checkout Action */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-3">
                <div className="flex items-center justify-between text-sm font-black">
                  <span className="text-slate-700 dark:text-slate-200">الإجمالي المستحق:</span>
                  <span className="text-lg text-emerald-600 dark:text-emerald-400">
                    {cartTotal} <span className="text-xs">د.ج</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCheckoutOrder}
                  disabled={cart.length === 0}
                  className={`w-full py-3 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg ${
                    cart.length === 0
                      ? 'bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed'
                      : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white active:scale-97'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تأكيد وتسجيل الخدمة ({cartTotal} د.ج)</span>
                </button>
              </div>

            </div>
          </div>

        </div>
      )}



      {/* ------------------------------------------------------------- */}
      {/* SUB-TAB 3: INVENTORY MANAGEMENT (إدارة المنتجات والمخزون) */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'inventory' && (
        <div className="space-y-6">
          
          {/* Inventory Overview Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="glass-panel p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                <Package className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block">إجمالي الأصناف:</span>
                <span className="text-lg font-black text-slate-900 dark:text-white">
                  {inventoryStats.totalItems} <span className="text-xs">صنف</span>
                </span>
              </div>
            </div>

            <div className="glass-panel p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block">تنبيهات انخفاض المخزون:</span>
                <span className="text-lg font-black text-rose-600 dark:text-rose-400">
                  {inventoryStats.lowStockCount} <span className="text-xs">منتجات</span>
                </span>
              </div>
            </div>

            <div className="glass-panel p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block">قيمة المخزون بسعر البيع:</span>
                <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {inventoryStats.totalInventoryValue} <span className="text-xs">د.ج</span>
                </span>
              </div>
            </div>
          </div>

          {/* Inventory Table */}
          <div className="glass-panel p-5 rounded-3xl space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-500" />
                <span>سجل منتجات المخزون والخدمات الاقتصادية</span>
              </h3>

              <button
                type="button"
                onClick={() => {
                  setItemForm({
                    nameAr: '',
                    nameEn: '',
                    category: 'snacks_beverages',
                    price: 100,
                    costPrice: 50,
                    stockQuantity: 50,
                    trackInventory: true,
                    minStockAlert: 10,
                    unit: 'قطعة',
                    description: ''
                  });
                  setEditingItem(null);
                  setIsAddItemModalOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة منتج جديد</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-700">
                    <th className="p-3 rounded-r-xl">اسم الخدمة/المنتج</th>
                    <th className="p-3">التصنيف</th>
                    <th className="p-3">سعر البيع</th>
                    <th className="p-3">سعر التكلفة</th>
                    <th className="p-3">الكمية بالمخزون</th>
                    <th className="p-3 rounded-l-xl text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {serviceItems.map(item => {
                    const isLow = item.trackInventory && (item.stockQuantity || 0) <= (item.minStockAlert || 10);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-all font-bold">
                        <td className="p-3 font-black text-slate-900 dark:text-white">
                          {item.nameAr}
                          {item.nameEn && <span className="text-[10px] text-slate-400 block font-normal">{item.nameEn}</span>}
                        </td>

                        <td className="p-3">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                            item.category === 'wifi'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
                              : item.category === 'snacks_beverages'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                                : 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'
                          }`}>
                            {getCategoryLabel(item.category)}
                          </span>
                        </td>

                        <td className="p-3 font-black text-emerald-600 dark:text-emerald-400">
                          {item.price} د.ج
                        </td>

                        <td className="p-3 text-slate-500">
                          {item.costPrice || 0} د.ج
                        </td>

                        <td className="p-3">
                          {item.trackInventory ? (
                            <span className={`font-black px-2 py-0.5 rounded-md ${
                              isLow ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300' : 'text-slate-800 dark:text-slate-200'
                            }`}>
                              {item.stockQuantity} {item.unit || ''}
                              {isLow && <span className="text-[9px] mr-1">(انخفاض!)</span>}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px]">خدمة غير محدودة</span>
                          )}
                        </td>

                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {item.trackInventory && (
                              <button
                                type="button"
                                onClick={() => setRestockItem({ item, addQuantity: 20 })}
                                className="px-2 py-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 rounded-lg text-[10px] font-black hover:bg-emerald-200 cursor-pointer"
                              >
                                + تزويد
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(item);
                                setItemForm({
                                  nameAr: item.nameAr,
                                  nameEn: item.nameEn || '',
                                  category: item.category,
                                  price: item.price,
                                  costPrice: item.costPrice || 0,
                                  stockQuantity: item.stockQuantity || 0,
                                  trackInventory: item.trackInventory,
                                  minStockAlert: item.minStockAlert || 10,
                                  unit: item.unit || 'قطعة',
                                  description: item.description || ''
                                });
                                setIsCustomCategoryMode(false);
                                setCustomCategoryInput('');
                                setIsAddItemModalOpen(true);
                              }}
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                              title="تعديل تفاصيل الصنف"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id, item.nameAr)}
                              className="p-1.5 bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-lg hover:bg-rose-600 hover:text-white cursor-pointer transition-all"
                              title="حذف الصنف من المخزون"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* SUB-TAB 4: REPORTS & REVENUE (تقارير الأرباح والعمليات) */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'reports' && (
        <div className="space-y-6">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="glass-panel p-5 rounded-3xl space-y-1">
              <span className="text-[10px] text-slate-400 font-bold block">مبيعات اليوم:</span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                {revenueStats.totalRevenueToday} <span className="text-xs">د.ج</span>
              </span>
            </div>

            <div className="glass-panel p-5 rounded-3xl space-y-1">
              <span className="text-[10px] text-slate-400 font-bold block">إجمالي المبيعات الكلية:</span>
              <span className="text-xl font-black text-blue-600 dark:text-blue-400">
                {revenueStats.totalRevenueAll} <span className="text-xs">د.ج</span>
              </span>
            </div>
          </div>

          {/* Orders History Table */}
          <div className="glass-panel p-5 rounded-3xl space-y-4">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <BarChart3 className="w-4 h-4 text-purple-500" />
              <span>سجل عمليات وطلبات الخدمات الاقتصادية المسجلة</span>
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black">
                    <th className="p-3 rounded-r-xl">رقم الطلب</th>
                    <th className="p-3">التاريخ والوقت</th>
                    <th className="p-3">النزيل/المستفيد</th>
                    <th className="p-3">المنتجات والخدمات</th>
                    <th className="p-3">طريقة التسديد</th>
                    <th className="p-3">المبلغ</th>
                    <th className="p-3 rounded-l-xl text-center">وصل الاستلام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {serviceOrders.map(order => (
                    <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 font-bold">
                      <td className="p-3 font-black text-amber-600 dark:text-amber-400">
                        #{order.id}
                      </td>

                      <td className="p-3 text-slate-500">
                        {order.date} • {new Date(order.timestamp).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })}
                      </td>

                      <td className="p-3 font-black text-slate-900 dark:text-white">
                        {order.guestName}
                        {order.roomNumber && <span className="text-[10px] text-slate-400 block">غرفة {order.roomNumber}</span>}
                      </td>

                      <td className="p-3 max-w-xs truncate text-[11px] text-slate-600 dark:text-slate-300">
                        {order.items.map(it => `${it.itemName}${it.variantName ? ` (${it.variantName})` : ''} ×${it.quantity}`).join('، ')}
                      </td>

                      <td className="p-3">
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          order.paymentMethod === 'added_to_room_tab'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
                        }`}>
                          {order.paymentMethod === 'added_to_room_tab' ? 'مدرج مع حساب الغرفة' : 'دفع نقدي فوري'}
                        </span>
                      </td>

                      <td className="p-3 font-black text-emerald-600 dark:text-emerald-400">
                        {order.totalAmount} د.ج
                      </td>

                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => setPrintingOrder(order)}
                          className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg text-[10px] font-black hover:bg-amber-500 hover:text-slate-950 cursor-pointer flex items-center gap-1 mx-auto"
                        >
                          <Printer className="w-3 h-3" />
                          <span>طباعة</span>
                        </button>
                      </td>
                    </tr>
                  ))}

                  {serviceOrders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400 font-bold">
                        لم يتم تسجيل أي طلبات خدمات اقتصادية حتى الآن.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 1: ADD / EDIT CATALOG ITEM */}
      {/* ------------------------------------------------------------- */}
      {isAddItemModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 max-w-lg w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {editingItem ? 'تعديل صنف/خدمة اقتصادية' : 'إضافة صنف/خدمة جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddItemModalOpen(false)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItemForm} className="space-y-3">
              <div>
                <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block mb-1">
                  اسم الصنف/الخدمة (بالعربية): *
                </label>
                <input
                  type="text"
                  required
                  value={itemForm.nameAr}
                  onChange={e => setItemForm({ ...itemForm, nameAr: e.target.value })}
                  placeholder="مثال: شاي بالنعناع، اشتراك واي فاي يومي..."
                  className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block mb-1">
                    التصنيف الرئيسي:
                  </label>
                  {!isCustomCategoryMode ? (
                    <select
                      value={itemForm.category}
                      onChange={e => {
                        if (e.target.value === 'NEW_CUSTOM_CATEGORY') {
                          setIsCustomCategoryMode(true);
                        } else {
                          setItemForm({ ...itemForm, category: e.target.value });
                        }
                      }}
                      className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
                    >
                      {availableCategories.map(cat => (
                        <option key={cat} value={cat}>
                          {cat === 'snacks_beverages' ? '☕ مأكولات ومشروبات' : cat === 'wifi' ? '📶 خدمة الواي فاي' : cat === 'other' ? '📦 خدمات أخرى' : `🏷️ ${cat}`}
                        </option>
                      ))}
                      <option value="NEW_CUSTOM_CATEGORY">➕ إضافة تصنيف جديد...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        required
                        value={customCategoryInput}
                        onChange={e => setCustomCategoryInput(e.target.value)}
                        placeholder="اسم التصنيف الجديد..."
                        className="w-full p-2 text-xs font-black rounded-xl border border-amber-400 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setIsCustomCategoryMode(false)}
                        className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-[10px] font-black rounded-lg text-slate-700 dark:text-slate-200 shrink-0"
                        title="إلغاء والعودة للقائمة"
                      >
                        إلغاء
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block mb-1">
                    الوحدة القياسية:
                  </label>
                  <input
                    type="text"
                    value={itemForm.unit}
                    onChange={e => setItemForm({ ...itemForm, unit: e.target.value })}
                    placeholder="كأس، قارورة، جلسة، كود..."
                    className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block mb-1">
                    سعر البيع للنزيل (د.ج): *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={itemForm.price}
                    onChange={e => setItemForm({ ...itemForm, price: Number(e.target.value) })}
                    className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block mb-1">
                    سعر التكلفة (د.ج):
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={itemForm.costPrice}
                    onChange={e => setItemForm({ ...itemForm, costPrice: Number(e.target.value) })}
                    className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Inventory Control Options */}
              <div className="p-3 bg-slate-100 dark:bg-slate-800/60 rounded-2xl space-y-2 border border-slate-200 dark:border-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.trackInventory}
                    onChange={e => setItemForm({ ...itemForm, trackInventory: e.target.checked })}
                    className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                    تفعيل تتبع الكميات بالمخزون لهذا الصنف
                  </span>
                </label>

                {itemForm.trackInventory && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="text-[10px] font-black text-slate-600 dark:text-slate-400 block mb-1">
                        الكمية المتاحة بالمخزون:
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={itemForm.stockQuantity}
                        onChange={e => setItemForm({ ...itemForm, stockQuantity: Number(e.target.value) })}
                        className="w-full p-2 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black text-slate-600 dark:text-slate-400 block mb-1">
                        حد التنبيه عند الانخفاض:
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={itemForm.minStockAlert}
                        onChange={e => setItemForm({ ...itemForm, minStockAlert: Number(e.target.value) })}
                        className="w-full p-2 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block mb-1">
                  وصف مختصر أو تفاصيل إضافية:
                </label>
                <textarea
                  rows={2}
                  value={itemForm.description}
                  onChange={e => setItemForm({ ...itemForm, description: e.target.value })}
                  placeholder="تفاصيل الخدمة أو محتوياتها..."
                  className="w-full p-2.5 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2">
                {editingItem ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddItemModalOpen(false);
                      handleDeleteItem(editingItem.id, editingItem.nameAr);
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 hover:bg-rose-600 hover:text-white text-xs font-black cursor-pointer transition-all flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف الصنف</span>
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddItemModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-black cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer shadow"
                  >
                    حفظ الصنف
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2: RESTOCK ITEM */}
      {/* ------------------------------------------------------------- */}
      {restockItem && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              تزويد شحنة مخزون جديدة: {restockItem.item.nameAr}
            </h3>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-700 dark:text-slate-300 block">
                الكمية المضافة للمخزون الحالي ({restockItem.item.stockQuantity} متوفر):
              </label>
              <input
                type="number"
                min={1}
                value={restockItem.addQuantity}
                onChange={e => setRestockItem({ ...restockItem, addQuantity: Number(e.target.value) })}
                className="w-full p-2.5 text-sm font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-center"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRestockItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-black cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmRestock}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer shadow"
              >
                تأكيد الإضافة للمخزون
              </button>
            </div>
          </div>
        </div>
      )}



      {/* ------------------------------------------------------------- */}
      {/* MODAL 4: PRINT RECEIPT VOUCHER */}
      {/* ------------------------------------------------------------- */}
      {printingOrder && (
        <PrintableReceipt
          hotelSettings={hotelSettings}
          onClose={() => setPrintingOrder(null)}
          receiptData={{
            receiptNumber: printingOrder.id && !isNaN(Number(printingOrder.id)) ? Number(printingOrder.id) : undefined,
            title: "وصل مبيعات وخدمات اقتصادية",
            subtitle: "سند استلام وتأكيد شراء خدمات مبيعات",
            date: printingOrder.date,
            time: new Date(printingOrder.timestamp).toLocaleTimeString('ar-DZ'),
            guestName: printingOrder.guestName,
            roomNumber: printingOrder.roomNumber,
            paymentMethod: printingOrder.paymentMethod === 'added_to_room_tab' ? 'room_tab' : 'cash',
            category: "خدمات اقتصادية ومبيعات",
            amount: printingOrder.totalAmount,
            items: printingOrder.items.map(it => ({
              name: `${it.itemName}${it.variantName ? ` (${it.variantName})` : ''}`,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              totalPrice: it.totalPrice
            }))
          }}
        />
      )}

    </div>
  );
}
