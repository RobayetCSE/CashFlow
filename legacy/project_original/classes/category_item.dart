class CategoryItem {
  int iconCodePoint;
  String? iconFontPackage;
  String? iconFontFamily;
  String text;
  String? description;
  String? parentCategoryName;

  CategoryItem(this.iconCodePoint, this.iconFontPackage, this.iconFontFamily,
      this.text, this.description, [this.parentCategoryName]);

  factory CategoryItem.fromJson(Map<String, dynamic> json) {
    return new CategoryItem(
      json['iconCodePoint'],
      json['iconFontPackage'],
      json['iconFontFamily'],
      json['text'],
      json['description'],
      json['parentCategoryName'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'iconCodePoint': this.iconCodePoint,
      'iconFontPackage': this.iconFontPackage,
      'iconFontFamily': this.iconFontFamily,
      'text': this.text,
      'description': this.description,
      'parentCategoryName': this.parentCategoryName,
    };
  }
}
