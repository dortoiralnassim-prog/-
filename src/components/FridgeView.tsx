import React, { useMemo, useState } from 'react';
import { Guest, ServiceItem, ServiceOrder, ServiceOrderItem, FinanceTransaction, HotelSettings } from '../types';
import { generateId, getLocalDateString } from '../utils';
import { Refrigerator, Plus, Minus, ShoppingCart, Edit, Trash2, PackagePlus, CheckCircle2, AlertTriangle, X } from 'lucide-react';

interface FridgeViewProps {
  serviceItems: ServiceItem[];
  onUpdateServiceItems: (items: ServiceItem[]) => void;
  serviceOrders: ServiceOrder[];
  onAddServiceOrder: (order: ServiceOrder, guestToUpdate?: { guestId: string; charge?: { id: string; name: string; amount: number; quantity: number; date: string; category?: string }; charges?: { id: string; name: string; amount: number; quantity: number; date: string; category?: string }[] }) => void;
  guests: Guest[];
  onRecordFinanceIncome?: (transaction: FinanceTransaction) => void;
  hotelSettings?: HotelSettings;
  currentUsername: string;
}

interface CartLine {
  item: ServiceItem;
  quantity: number;
  unitPrice: number;
}

const emptyItemForm = {
  nameAr: '',
  nameEn: '',
  price: 50,
  costPrice: 25,
  stockQuantity: 20,
  minStockAlert: 5,
  unit: 'قطعة',
  trackInventory: true
};

export default function FridgeView({
  serviceItems,
  onUpdateServiceItems,
  serviceOrders,
  onAddServiceOrder,
  guests,
  onRecordFinanceIncome,
  currentUsername
}: FridgeViewProps) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedGuestId, setSelectedGuestId] = useState<string>('direct_cash');
  const [paymentMethod, setPaymentMethod] = useState<'added_to_room_tab' | 'paid_cash'>('added_to_room_tab');
  const [orderNotes, setOrderNotes] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isManageOpen, setIsManageOpen] = useState(false);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ServiceItem | null>(null);
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [restockItem, setRestockItem] = useState<{ item: ServiceItem; addQuantity: number } | null>(null);

  const fridgeItems = useMemo(() => serviceItems.filter(i => i.category === 'fridge'), [serviceItems]);
  const activeGuests = useMemo(() => guests.filter(g => !g.checkoutConfirmed), [guests]);
  const selectedGuest = useMemo(() => {
    if (selectedGuestId === 'direct_cash') return null;
    return activeGuests.find(g => g.id === selectedGuestId) || null;
  }, [selectedGuestId, activeGuests]);

  const cartTotal = useMemo(() => cart.reduce((sum, c) => sum + c.unitPrice * c.quantity, 0), [cart]);
  const lowStockCount = useMemo(() => fridgeItems.filter(i => i.trackInventory && (i.stockQuantity || 0) <= (i.minStockAlert || 0)).length, [fridgeItems]);

  const handleAddToCart = (item: ServiceItem) => {
    if (item.trackInventory) {
      const currentInCart = cart.find(c => c.item.id === item.id)?.quantity || 0;
      if ((item.stockQuantity || 0) < currentInCart + 1) {
        setErrorMessage(`عذراً، الكمية المتوفرة من "${item.nameAr}" غير كافية (${item.stockQuantity || 0} متوفر فقط).`);
        return;
      }
    }
    setCart(prev => {
      const existingIdx = prev.findIndex(c => c.item.id === item.id);
      if (existingIdx > -1) {
        return prev.map((c, i) => i === existingIdx ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { item, quantity: 1, unitPrice: item.price }];
    });
  };

  const handleUpdateCartQuantity = (index: number, delta: number) => {
    setCart(prev => {
      if (index < 0 || index >= prev.length) return prev;
      const line = prev[index];
      const newQty = line.quantity + delta;
      if (newQty <= 0) return prev.filter((_, i) => i !== index);
      if (delta > 0 && line.item.trackInventory && (line.item.stockQuantity || 0) < newQty) {
        setErrorMessage(`لا توجد كمية كافية بالمخزون. المتاح حالياً: ${line.item.stockQuantity}`);
        return prev;
      }
      return prev.map((c, i) => i === index ? { ...c, quantity: newQty } : c);
    });
  };

  const handleCheckoutOrder = () => {
    if (cart.length === 0) {
      setErrorMessage('السلة فارغة. الرجاء اختيار بعض المنتجات أولاً.');
      return;
    }
    setErrorMessage(null);

    const todayStr = getLocalDateString();
    const orderId = `FRIDGE-${Date.now().toString().slice(-6)}`;

    const orderItems: ServiceOrderItem[] = cart.map(c => ({
      itemId: c.item.id,
      itemName: c.item.nameAr,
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

    // 1. Decrement stock across the full catalog (not just fridge items) to avoid clobbering other categories.
    const updatedCatalog = serviceItems.map(si => {
      const match = cart.find(c => c.item.id === si.id);
      if (match && si.trackInventory) {
        return { ...si, stockQuantity: Math.max(0, (si.stockQuantity || 0) - match.quantity) };
      }
      return si;
    });
    onUpdateServiceItems(updatedCatalog);

    // 2. Room-tab charge (itemized, tagged 'fridge' for future reporting) or cash income record.
    let guestUpdatePayload: { guestId: string; charges: { id: string; name: string; amount: number; quantity: number; date: string; category?: string }[] } | undefined;
    if (selectedGuest && paymentMethod === 'added_to_room_tab') {
      guestUpdatePayload = {
        guestId: selectedGuest.id,
        charges: cart.map(c => ({
          id: generateId(),
          name: `الثلاجة: ${c.item.nameAr}`,
          amount: c.unitPrice,
          quantity: c.quantity,
          date: todayStr,
          category: 'fridge'
        }))
      };
    } else if (onRecordFinanceIncome) {
      const itemsSummary = cart.map(c => `${c.item.nameAr} (${c.quantity})`).join(' + ');
      onRecordFinanceIncome({
        id: generateId(),
        type: 'income',
        category: 'الثلاجة',
        amount: cartTotal,
        date: todayStr,
        description: `مبيعات الثلاجة #${orderId}: ${itemsSummary} - ${newOrder.guestName}`,
        paymentMethod: 'نقدي',
        recordedBy: currentUsername,
        timestamp: Date.now()
      });
    }

    onAddServiceOrder(newOrder, guestUpdatePayload);

    setCart([]);
    setOrderNotes('');
    const targetName = selectedGuest ? `غرفة ${selectedGuest.roomNumber} (${selectedGuest.firstNameAr} ${selectedGuest.lastNameAr})` : 'زائر مباشر';
    const payText = paymentMethod === 'added_to_room_tab' && selectedGuest ? 'وإدراجها في حساب الغرفة' : 'وتسجيل التسديد النقدي';
    setSuccessMessage(`تم تسجيل بيع الثلاجة بقيمة ${cartTotal} د.ج لـ ${targetName} ${payText} بنجاح.`);
    setTimeout(() => setSuccessMessage(null), 6000);
  };

  const openAddItemModal = () => {
    setEditingItem(null);
    setItemForm(emptyItemForm);
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: ServiceItem) => {
    setEditingItem(item);
    setItemForm({
      nameAr: item.nameAr,
      nameEn: item.nameEn || '',
      price: item.price,
      costPrice: item.costPrice || 0,
      stockQuantity: item.stockQuantity || 0,
      minStockAlert: item.minStockAlert || 0,
      unit: item.unit || 'قطعة',
      trackInventory: item.trackInventory
    });
    setIsItemModalOpen(true);
  };

  const handleSaveItemForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.nameAr.trim()) {
      setErrorMessage('الرجاء كتابة اسم الصنف.');
      return;
    }
    if (editingItem) {
      onUpdateServiceItems(serviceItems.map(i => i.id === editingItem.id ? {
        ...i,
        ...itemForm,
        price: Number(itemForm.price),
        costPrice: Number(itemForm.costPrice),
        stockQuantity: Number(itemForm.stockQuantity),
        minStockAlert: Number(itemForm.minStockAlert)
      } : i));
    } else {
      const newItem: ServiceItem = {
        id: `fridge-${generateId()}`,
        category: 'fridge',
        ...itemForm,
        price: Number(itemForm.price),
        costPrice: Number(itemForm.costPrice),
        stockQuantity: Number(itemForm.stockQuantity),
        minStockAlert: Number(itemForm.minStockAlert),
        isAvailable: true
      };
      onUpdateServiceItems([newItem, ...serviceItems]);
    }
    setIsItemModalOpen(false);
    setEditingItem(null);
  };

  const handleDeleteItem = (item: ServiceItem) => {
    if (window.confirm(`هل تريد حذف "${item.nameAr}" نهائياً من الثلاجة؟`)) {
      onUpdateServiceItems(serviceItems.filter(i => i.id !== item.id));
    }
  };

  const handleConfirmRestock = () => {
    if (!restockItem || restockItem.addQuantity <= 0) return;
    onUpdateServiceItems(serviceItems.map(i => i.id === restockItem.item.id
      ? { ...i, stockQuantity: (i.stockQuantity || 0) + Number(restockItem.addQuantity) }
      : i));
    setRestockItem(null);
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 text-right font-sans pb-24" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Refrigerator className="w-5 h-5 text-sky-600" />
          الثلاجة ({fridgeItems.length} صنف)
          {lowStockCount > 0 && (
            <span className="text-[10px] font-black bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 px-2 py-0.5 rounded-lg">
              {lowStockCount} صنف على وشك النفاد
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={() => setIsManageOpen(prev => !prev)}
          className="text-xs font-bold text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5"
        >
          {isManageOpen ? 'إخفاء إدارة الأصناف' : 'إدارة الأصناف'}
        </button>
      </div>

      {successMessage && (
        <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-sm font-bold rounded-xl p-3">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="flex items-center gap-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-sm font-bold rounded-xl p-3">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="mr-auto"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {isManageOpen && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-300">إدارة أصناف الثلاجة</h3>
            <button type="button" onClick={openAddItemModal} className="flex items-center gap-1 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl">
              <PackagePlus className="w-3.5 h-3.5" /> إضافة صنف
            </button>
          </div>
          <div className="grid gap-2">
            {fridgeItems.map(item => (
              <div key={item.id} className="flex items-center justify-between gap-2 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">{item.nameAr}</div>
                  <div className="text-slate-400">{item.price} د.ج · المخزون: {item.stockQuantity ?? '—'} {item.unit}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => setRestockItem({ item, addQuantity: 10 })} className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800" title="إعادة تخزين">
                    <PackagePlus className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => openEditItemModal(item)} className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800" title="تعديل">
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => handleDeleteItem(item)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800" title="حذف">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
          {fridgeItems.map(item => {
            const isLowStock = item.trackInventory && (item.stockQuantity || 0) <= (item.minStockAlert || 0);
            const isOutOfStock = item.trackInventory && (item.stockQuantity || 0) <= 0;
            return (
              <div key={item.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">{item.nameAr}</div>
                    <div className="text-xs text-slate-400">{item.price} د.ج / {item.unit}</div>
                  </div>
                  {isLowStock && (
                    <span className="text-[9px] font-black bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 px-1.5 py-0.5 rounded-lg shrink-0">
                      {isOutOfStock ? 'نفد المخزون' : 'مخزون منخفض'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleAddToCart(item)}
                  className="mt-auto flex items-center justify-center gap-1.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl py-2"
                >
                  <Plus className="w-3.5 h-3.5" /> إضافة للسلة
                </button>
              </div>
            );
          })}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 h-fit">
          <h3 className="text-sm font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <ShoppingCart className="w-4 h-4" /> السلة
          </h3>
          {cart.length === 0 ? (
            <p className="text-xs text-slate-400">السلة فارغة.</p>
          ) : (
            <div className="space-y-2">
              {cart.map((line, index) => (
                <div key={line.item.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">{line.item.nameAr}</span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => handleUpdateCartQuantity(index, -1)} className="p-1 rounded-md bg-slate-100 dark:bg-slate-800"><Minus className="w-3 h-3" /></button>
                    <span className="w-5 text-center font-bold">{line.quantity}</span>
                    <button type="button" onClick={() => handleUpdateCartQuantity(index, 1)} className="p-1 rounded-md bg-slate-100 dark:bg-slate-800"><Plus className="w-3 h-3" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-sm font-black border-t border-slate-200 dark:border-slate-800 pt-2">
            <span>الإجمالي</span>
            <span>{cartTotal} د.ج</span>
          </div>

          <label className="block">
            <span className="text-[10px] font-bold text-slate-500">النزيل</span>
            <select
              value={selectedGuestId}
              onChange={(e) => setSelectedGuestId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
            >
              <option value="direct_cash">دفع نقدي مباشر</option>
              {activeGuests.map(g => (
                <option key={g.id} value={g.id}>{`غرفة ${g.roomNumber} - ${g.firstNameAr} ${g.lastNameAr}`}</option>
              ))}
            </select>
          </label>

          {selectedGuest && (
            <div className="flex gap-2 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setPaymentMethod('added_to_room_tab')}
                className={`flex-1 rounded-lg py-1.5 border ${paymentMethod === 'added_to_room_tab' ? 'bg-sky-600 text-white border-sky-600' : 'border-slate-300 dark:border-slate-700 text-slate-500'}`}
              >
                على حساب الغرفة
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('paid_cash')}
                className={`flex-1 rounded-lg py-1.5 border ${paymentMethod === 'paid_cash' ? 'bg-sky-600 text-white border-sky-600' : 'border-slate-300 dark:border-slate-700 text-slate-500'}`}
              >
                دفع نقدي
              </button>
            </div>
          )}

          <textarea
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder="ملاحظات (اختياري)"
            rows={2}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
          />

          <button
            type="button"
            onClick={handleCheckoutOrder}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black rounded-xl py-2.5"
          >
            تأكيد البيع
          </button>
        </div>
      </div>

      {isItemModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setIsItemModalOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleSaveItemForm} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm space-y-3">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">{editingItem ? 'تعديل صنف' : 'إضافة صنف جديد'}</h3>
            <input required value={itemForm.nameAr} onChange={(e) => setItemForm(f => ({ ...f, nameAr: e.target.value }))} placeholder="اسم الصنف" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={itemForm.price} onChange={(e) => setItemForm(f => ({ ...f, price: Number(e.target.value) }))} placeholder="السعر" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs" />
              <input type="number" value={itemForm.stockQuantity} onChange={(e) => setItemForm(f => ({ ...f, stockQuantity: Number(e.target.value) }))} placeholder="المخزون" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={itemForm.minStockAlert} onChange={(e) => setItemForm(f => ({ ...f, minStockAlert: Number(e.target.value) }))} placeholder="حد التنبيه" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs" />
              <input value={itemForm.unit} onChange={(e) => setItemForm(f => ({ ...f, unit: e.target.value }))} placeholder="الوحدة" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs" />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="submit" className="flex-1 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl py-2">حفظ</button>
              <button type="button" onClick={() => setIsItemModalOpen(false)} className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-xl py-2">إلغاء</button>
            </div>
          </form>
        </div>
      )}

      {restockItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setRestockItem(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-xs space-y-3">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">إعادة تخزين "{restockItem.item.nameAr}"</h3>
            <input
              type="number"
              min={1}
              value={restockItem.addQuantity}
              onChange={(e) => setRestockItem(prev => prev ? { ...prev, addQuantity: Number(e.target.value) } : prev)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs"
            />
            <div className="flex gap-2">
              <button type="button" onClick={handleConfirmRestock} className="flex-1 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl py-2">تأكيد</button>
              <button type="button" onClick={() => setRestockItem(null)} className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-xl py-2">إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
