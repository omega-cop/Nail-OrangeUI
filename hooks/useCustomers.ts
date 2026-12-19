
import { useCallback } from 'react';
import { usePersistedState } from './usePersistedState';
import { accountStorageKey } from '../lib/accountStorage';
import type { Customer } from '../types';

const useCustomers = (uid: string) => {
  const customersKey = accountStorageKey(uid, 'nailSpaCustomers');
  const [customers, setCustomers] = usePersistedState<Customer[]>(customersKey, () => {
    try {
      const stored = localStorage.getItem(customersKey);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error("Error reading customers from localStorage", error);
      return [];
    }
  });

  const addCustomer = useCallback((customerData: Omit<Customer, 'id'>) => {
    const newCustomer: Customer = {
      ...customerData,
      id: 'cust-' + Date.now() + Math.random().toString(36).substr(2, 9),
    };
    return setCustomers(prev => [...prev, newCustomer]);
  }, [setCustomers]);

  const updateCustomer = useCallback((updatedCustomer: Customer) => {
    return setCustomers(prev =>
      prev.map(c => (c.id === updatedCustomer.id ? updatedCustomer : c))
    );
  }, [setCustomers]);

  const deleteCustomer = useCallback((id: string) => {
    return setCustomers(prev => prev.filter(c => c.id !== id));
  }, [setCustomers]);

  return { customers, addCustomer, updateCustomer, deleteCustomer };
};

export default useCustomers;
