export interface Filters {
  qc: string[];
  sex: string[];
  includePresentDay: boolean;
  includeOutliers: boolean;
  isoA3: string | null;
  period: string | null;
  yHap: string;
  mtHap: string;
  minSnps: number;
}

export const DEFAULT_FILTERS: Filters = {
  qc: ["PASS"],
  sex: [],
  includePresentDay: false,
  includeOutliers: false,
  isoA3: null,
  period: null,
  yHap: "",
  mtHap: "",
  minSnps: 0,
};

export interface SampleRow {
  genetic_id: string;
  master_key: string;
  lon: number;
  lat: number;
  year_ce: number;
  qc_bucket: string;
  is_outlier: boolean;
  molecular_sex: string;
  period: string | null;
  culture: string | null;
  population_label: string | null;
  group_id: string;
  country_name: string | null;
  region: string | null;
  y_hap_terminal: string | null;
  y_hap_isogg: string | null;
  mt_hap: string | null;
  n_snps_1240k: number | null;
  date_provenance: string;
  full_date: string | null;
  publication: string | null;
  doi: string | null;
  repository: string | null;
  locality: string | null;
}

export interface FacetValues {
  countries: { isoA3: string; name: string; n: number }[];
  periods: { period: string; n: number }[];
  qc: { bucket: string; n: number }[];
  yearExtent: [number, number];
  snpMax: number;
}

export interface HistogramBin {
  bin: number;
  n: number;
}
