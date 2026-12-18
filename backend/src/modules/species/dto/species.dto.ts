export interface SpeciesDto {
  id: string;
  nameBn: string;
  nameEn: string;
  scientificName: string | null;
  category: string;
  isPublished: boolean;
  status: string;
}

export interface SpeciesListResponseDto {
  species: SpeciesDto[];
  requestId: string;
}
