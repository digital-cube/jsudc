import { evaluateFilter, filter } from "@jsudc/core";

const f = filter.and(filter.eq("city", "Beograd"), filter.between("employees", 100, 200));

evaluateFilter(f, { city: "Beograd", employees: 150 }); // true
