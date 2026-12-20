export const phone = "+7 977 496-42-42";
const digits = phone.replace(/\D/g, "");
export const tel = "tel:+" + digits;
export const whatsapp = (text) =>
  "https://wa.me/" + digits + "?text=" + encodeURIComponent(text);
export const discuss = (detail) =>
  document.dispatchEvent(new CustomEvent("discuss", { detail }));
export const factoryUrl = (id) =>
  ["mgs", "renessans"].includes(id)
    ? "/fabriki/" + id + "/"
    : "/catalog/?factory=" + encodeURIComponent(id);
