import { businessDate, parseDateOnly } from '../lib/data/businessDates.ts';
import { encode, validateNewTotal } from '../lib/data/firestoreCodec.ts';
import { businessRevenueWindows, revenueByBusinessDay } from '../lib/data/revenue.ts';
import type { Bill, Booking, Customer, PredefinedService, ServiceCategory } from '../types.ts';

export const demoPrefix = 'demo-ui-v1';
const sequence = (length: number) => Array.from({ length }, (_, index) => index);
const id = (group: string, index: number) => `${demoPrefix}-${group}-${String(index + 1).padStart(3, '0')}`;
const catalog = [
  ['Chăm sóc móng', ['Cắt da và dũa móng tay', 45000], ['Cắt da và dũa móng chân', 55000],
    ['Dưỡng móng và biểu bì', 65000], ['Chăm sóc móng tay trọn gói', 120000], ['Chăm sóc móng chân trọn gói', 145000]],
  ['Sơn móng', ['Sơn thường một màu', 65000], ['Sơn gel tay một màu', 135000], ['Sơn gel chân một màu', 155000],
    ['Sơn thạch trong', 170000], ['Sơn gel mắt mèo ánh nhũ', 220000]],
  ['Trang trí móng', ['Vẽ hoa nét mảnh', 45000], ['Trang trí nơ nổi', 55000], ['Viền đầu móng kiểu Pháp', 105000],
    ['Phối màu chuyển sắc', 150000], ['Thiết kế chuyển sắc hoa sứ và điểm ngọc trai cho cả bộ móng', 290000]],
  ['Nối và đắp móng', ['Sửa móng gãy', 35000], ['Nối móng mềm một ngón', 45000], ['Đắp gel bảo vệ móng', 210000],
    ['Nối móng dáng hạnh nhân', 350000], ['Đắp bột và tạo dáng cả bộ', 420000]],
  ['Chăm sóc tay và chân', ['Ngâm chân thảo mộc', 80000], ['Tẩy tế bào chết bàn tay', 100000],
    ['Ủ dưỡng bàn chân', 130000], ['Massage tay thư giãn', 145000], ['Chăm sóc gót chân chuyên sâu', 240000]],
  ['Tháo móng và gói dịch vụ', ['Tháo sơn gel', 60000], ['Tháo móng nối', 95000], ['Phục hồi sau tháo móng', 140000],
    ['Gói sơn gel tay và chân', 285000], ['Gói chăm sóc cô dâu và thiết kế móng theo tông trang phục', 650000]],
] as const;
const names = ['Nguyễn Thị Minh Anh', 'Trần Ngọc Ánh Dương', 'Lê Hoàng Bảo Trâm', 'Phạm Thu Hà', 'Võ Khánh Linh',
  'Đỗ Hà Phương', 'Bùi Quỳnh Chi', 'Đặng Mai Ngọc', 'Hồ Bích Thủy', 'Vũ Lan Hương',
  'Tạ Kim Oanh', 'Phan Diễm My', 'Đinh Thanh Trúc', 'Đoàn Gia Hân', 'Huỳnh Nhã Uyên',
  'Ngô Thùy An', 'Trương Ngọc Quế', 'Cao Bảo Châu', 'Mai Ngọc Nhi', 'Lương Khánh Vy',
  'Lý Bảo Ngân', 'Hà Yến Nhi', 'Tôn Minh Tú', 'Dương Hạnh Nguyên', 'Lâm Tuệ Mẫn',
  'Hoàng Như Quỳnh', 'Châu Tú Anh', 'Tô Hải Yến', 'Đào Thanh Tâm', 'Nguyễn Quỳnh Như',
  'Trần Nhật Hạ', 'Lê Tường Vi', 'Phạm Vân Anh', 'Võ Hoài Thương', 'Bùi Hương Giang',
  'Đặng Diệu Linh', 'Hồ Thanh Mai', 'Vũ Phương Uyên', 'Đỗ Minh Châu', 'Phan Thiên Kim',
  'Đinh Thảo Nhi', 'Đoàn Bình An', 'Huỳnh Trà My', 'Ngô Thanh Huyền', 'Cao Hà My',
  'Lương Bích Ngọc', 'Đào Tố Uyên', 'Mai Bảo Yến', 'Nguyễn Thị Ngọc Ánh Phương Anh',
  'Trần Lê Hoàng Ngọc Khánh An Nhiên'];
const note = 'Dữ liệu demo. Khách muốn tông màu nhẹ và dáng móng gọn. So sánh hai mẫu dưới ánh sáng tự nhiên, kiểm tra độ dài từng ngón trước khi chốt. Cần dành thêm thời gian để thống nhất với khách nếu kết hợp vẽ tay, mắt mèo hoặc đính ngọc trai.';

function offset(day: string, days: number) {
  const date = parseDateOnly(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function instant(day: string, slot: number) {
  const hour = String(8 + slot % 12).padStart(2, '0');
  const minute = ['05', '20', '35', '50'][slot % 4];
  return `${day}T${hour}:${minute}:00+07:00`;
}

export function makeStagingDemo(day: string) {
  const through = parseDateOnly(day);
  const categories: ServiceCategory[] = catalog.map(([name], index) => ({ id: id('cat', index), name: `Demo · ${name}` }));
  const services: PredefinedService[] = catalog.flatMap(([, ...group], category) => group.map(([name, price], index) => {
    const key = id('svc', category * 5 + index);
    return index === 4
      ? { id: key, name, price: 0, priceType: 'variable', allowQuantity: false, categoryId: categories[category].id,
        variants: [{ id: 'standard', name: 'Tiêu chuẩn', price }, { id: 'premium', name: 'Nâng cao', price: price + 80000 }] }
      : { id: key, name, price, priceType: 'fixed', allowQuantity: index === 0, categoryId: categories[category].id };
  }));
  const customers: Customer[] = names.map((name, index) => ({
    id: id('cus', index), name: `${name} (demo)`, phone: `000000${String(index + 1).padStart(4, '0')}`,
    dob: `${1978 + index % 28}-${String(1 + index % 12).padStart(2, '0')}-${String(1 + index % 27).padStart(2, '0')}`,
  }));
  function sale(kind: 'bill' | 'apt', index: number, date: string): Bill {
    const customer = customers[(index + (kind === 'apt' ? 19 : 0)) % customers.length];
    const items = sequence(index % 10 === 0 ? 6 : 1 + index % 4).map(line => {
      const service = services[(index * 7 + line * 11) % services.length];
      const variant = service.variants?.[(index + line) % 2];
      const quantity = service.allowQuantity && line % 2 === 0 ? 2 : 1;
      return { id: `line-${line + 1}`, serviceId: service.id, name: service.name,
        price: (variant?.price ?? service.price) * quantity, quantity, ...(variant ? { variantName: variant.name } : {}) };
    });
    const subtotal = items.reduce((sum, line) => sum + line.price, 0);
    const discountType = index % 4 === 0 ? 'percent' : index % 4 === 1 ? 'amount' : undefined;
    const discountValue = discountType === 'percent' ? 5 + (index % 5) * 5 : 10000 + (index % 5) * 10000;
    const discount = discountType === 'percent' ? Math.round(subtotal * discountValue / 100) : discountType ? discountValue : 0;
    return {
      id: id(kind, index), customerId: customer.id, customerName: customer.name, items, date,
      total: Math.max(0, subtotal - discount), ...(discountType ? { discountType, discountValue } : {}),
      note: index % 8 === 0 ? note.repeat(2) : ['Dữ liệu demo. Ưu tiên màu nude.', 'Dữ liệu demo. Dưỡng móng nhạy cảm.',
        'Dữ liệu demo. Chọn mẫu đơn giản và hẹn giờ thuận tiện.'][index % 3],
    };
  }
  const bills = sequence(150).map(index => {
    const monthOffset = Math.floor(index / 50);
    const end = monthOffset === 0 ? through : new Date(Date.UTC(through.getUTCFullYear(), through.getUTCMonth() - monthOffset + 1, 0));
    const date = offset(end.toISOString().slice(0, 10), -(index % 50 % end.getUTCDate()));
    return sale('bill', index, instant(date, date === day ? index % 2 : index));
  });
  const bookings: Booking[] = sequence(40).map(index => {
    const days = index < 14 ? index - 14 : index < 22 ? 0 : 1 + (index - 22) % 14;
    return { ...sale('apt', index, instant(offset(day, days), index)), createdAt: instant(offset(day, Math.min(-7, days - 3)), index) };
  });

  categories.forEach(row => encode.categories(row));
  services.forEach(row => encode.services(row));
  customers.forEach(row => encode.customers(row));
  bills.forEach(row => { encode.bills(row); validateNewTotal(row); });
  bookings.forEach(row => { encode.bookings(row); validateNewTotal(row); });
  const days = revenueByBusinessDay(bills);
  const { weekStart, weekEnd, month } = businessRevenueWindows(day);
  const revenue = (include: (date: string) => boolean) => [...days].reduce((total, [date, amount]) => total + (include(date) ? amount : 0), 0);
  return { categories, services, customers, bills, bookings, summary: {
    day, billDays: days.size, today: days.get(day) ?? 0, thisWeek: revenue(date => date >= weekStart && date < weekEnd),
    thisMonth: revenue(date => date.startsWith(month)), all: revenue(() => true),
    appointments: {
      past: bookings.filter(row => businessDate(row.date) < day).length,
      today: bookings.filter(row => businessDate(row.date) === day).length,
      future: bookings.filter(row => businessDate(row.date) > day).length,
    },
  } };
}
