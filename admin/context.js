import { createContext, useContext } from "react";
export const Admin = createContext(null);
export const useAdmin = () => useContext(Admin);
export const sections = {
  products: "Товары",
  categories: "Категории",
  factories: "Фабрики",
  offers: "Акции",
};
