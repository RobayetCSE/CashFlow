// CashFlow native Style Lab -- independent GTK window to restore mouse events.
// No third-party Flutter WebView plugin / WPE backend required.
#include <webkit2/webkit2.h>
#include <glib/gstdio.h>
#include <initializer_list>

static GtkWidget* cashflow_style_panel = nullptr;
static GtkWidget* cashflow_style_window = nullptr;
static GtkWidget* cashflow_style_webview = nullptr;
static GtkWidget* cashflow_flutter_view = nullptr;
static GtkWidget* cashflow_style_status = nullptr;

static void cashflow_set_style_status(const gchar* message) {
  if (cashflow_style_status) {
    gtk_label_set_text(GTK_LABEL(cashflow_style_status), message);
    gtk_widget_show(cashflow_style_status);
  }
}

static void cashflow_style_load_changed(WebKitWebView*, WebKitLoadEvent event, gpointer) {
  if (event == WEBKIT_LOAD_STARTED) cashflow_set_style_status("Loading Tailwind + Sass HTML...");
  if (event == WEBKIT_LOAD_FINISHED) cashflow_set_style_status("Page loaded. If the page is still blank, WebKit drawing failed.");
}


static void cashflow_close_style_lab(GtkWidget*, gpointer) {
  if (cashflow_style_window) {
    gtk_widget_hide(cashflow_style_window);
    if (cashflow_flutter_view) gtk_widget_grab_focus(cashflow_flutter_view);
  }
}

static gchar* cashflow_style_asset_path() {
  g_autofree gchar* executable = g_file_read_link("/proc/self/exe", nullptr);
  if (!executable) return nullptr;
  g_autofree gchar* bin_dir = g_path_get_dirname(executable);
  return g_build_filename(bin_dir, "data", "flutter_assets", "assets",
                          "style_lab", "compiled_demo.html", nullptr);
}

static void cashflow_style_method_handler(FlMethodChannel*,
                                          FlMethodCall* method_call,
                                          gpointer) {
  const gchar* name = fl_method_call_get_name(method_call);
  if (g_strcmp0(name, "hide") == 0) {
    cashflow_close_style_lab(nullptr, nullptr);
    fl_method_call_respond_success(method_call, nullptr, nullptr);
    return;
  }
  if (g_strcmp0(name, "show") == 0) {
    g_autofree gchar* path = cashflow_style_asset_path();
    if (!path || !g_file_test(path, G_FILE_TEST_IS_REGULAR)) {
      g_autofree gchar* msg = g_strdup_printf(
          "Style Lab asset missing: %s", path ? path : "unknown path");
      fl_method_call_respond_error(method_call, "asset_missing", msg,
                                   nullptr, nullptr);
      return;
    }
    g_autoptr(GError) error = nullptr;
    g_autofree gchar* uri = g_filename_to_uri(path, nullptr, &error);
    if (!uri) {
      fl_method_call_respond_error(method_call, "invalid_asset_uri",
          error ? error->message : "Could not convert asset to URI",
          nullptr, nullptr);
      return;
    }
    g_autofree gchar* contents = nullptr;
    gsize length = 0;
    if (!g_file_get_contents(path, &contents, &length, &error)) {
      fl_method_call_respond_error(method_call, "asset_read_failed",
          error ? error->message : "Could not read compiled HTML", nullptr, nullptr);
      return;
    }
    if (length < 100 || !g_strstr_len(contents, length, "<html")) {
      fl_method_call_respond_error(method_call, "invalid_html",
          "Compiled Style Lab HTML is empty or invalid", nullptr, nullptr);
      return;
    }
    gtk_widget_show_all(cashflow_style_window);
    gtk_window_present(GTK_WINDOW(cashflow_style_window));
    cashflow_set_style_status("Loading embedded Tailwind + Sass HTML...");
    // Loading from memory avoids file:// restrictions in WebKit's web process.
    // The file URI is only the base for relative resources (CSS is already inline).
    webkit_web_view_load_html(WEBKIT_WEB_VIEW(cashflow_style_webview), contents, uri);
    gtk_widget_queue_draw(cashflow_style_webview);
    fl_method_call_respond_success(method_call, nullptr, nullptr);
    return;
  }
  fl_method_call_respond_not_implemented(method_call, nullptr);
}

static gboolean cashflow_style_failed(WebKitWebView*, WebKitLoadEvent,
                                  gchar*, GError* error, gpointer) {
  g_warning("CashFlow Style Lab WebKit load error: %s", error->message);
  cashflow_set_style_status(error->message);
  return TRUE;
}


// Native controls work even when embedded WebKit pointer events are unavailable.
static GtkWidget* cashflow_add_dialog = nullptr;
static GtkWidget* cashflow_desc_entry = nullptr;
static GtkWidget* cashflow_amount_entry = nullptr;
static GtkWidget* cashflow_type_combo = nullptr;
static GtkWidget* cashflow_category_combo = nullptr;
static GtkWidget* cashflow_date_entry = nullptr;
static GtkWidget* cashflow_filter_combo = nullptr;
static GtkWidget* cashflow_filter_entry = nullptr;

// WebKitGTK 2.40+ API: deprecated API fails with -Werror.
// Fire-and-forget is intentional: native button interactions do not need
// the JavaScript return value. WebKit frees the async result internally.
static void cashflow_call_js(const gchar* expression) {
  if (!cashflow_style_webview || !expression) return;
  webkit_web_view_evaluate_javascript(
      WEBKIT_WEB_VIEW(cashflow_style_webview),
      expression, -1, nullptr, nullptr, nullptr, nullptr, nullptr);
}
static gchar* cashflow_encoded(const gchar* s) {
  return g_uri_escape_string(s ? s : "", nullptr, FALSE);
}
static void cashflow_native_add(GtkWidget*, gpointer) {
  GtkWidget* dialog=gtk_dialog_new_with_buttons("Add demo transaction",
      GTK_WINDOW(cashflow_style_window), GTK_DIALOG_MODAL, "Cancel", GTK_RESPONSE_CANCEL,
      "Save", GTK_RESPONSE_ACCEPT, nullptr);
  GtkWidget* box=gtk_dialog_get_content_area(GTK_DIALOG(dialog));
  GtkWidget* grid=gtk_grid_new();
  gtk_grid_set_row_spacing(GTK_GRID(grid), 9);
  gtk_grid_set_column_spacing(GTK_GRID(grid), 12);
  gtk_container_set_border_width(GTK_CONTAINER(grid), 16);
  gtk_container_add(GTK_CONTAINER(box), grid);
  GtkWidget* desc=gtk_entry_new();
  GtkWidget* amount=gtk_entry_new();
  GtkWidget* type=gtk_combo_box_text_new();
  GtkWidget* cat=gtk_combo_box_text_new();
  GtkWidget* date=gtk_entry_new();
  gtk_entry_set_placeholder_text(GTK_ENTRY(desc), "e.g. Freelance work");
  gtk_entry_set_placeholder_text(GTK_ENTRY(amount), "e.g. 5000");
  gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(type), "expense");
  gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(type), "income");
  gtk_combo_box_set_active(GTK_COMBO_BOX(type), 0);
  for(const char* c : {"Food","Salary","Transport","Shopping","Freelance","Bills","Other"})
    gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(cat), c);
  gtk_combo_box_set_active(GTK_COMBO_BOX(cat), 0);
  GDateTime* now=g_date_time_new_now_local();
  gchar* date_text=g_date_time_format(now, "%Y-%m-%d");
  gtk_entry_set_text(GTK_ENTRY(date), date_text);
  g_free(date_text);g_date_time_unref(now);
  GtkWidget* fields[]={desc,amount,type,cat,date};
  const char* labels[]={"Description","Amount (BDT)","Type","Category","Date (YYYY-MM-DD)"};
  for(int i=0;i<5;i++){
    GtkWidget* lab=gtk_label_new(labels[i]);
    gtk_label_set_xalign(GTK_LABEL(lab),0);
    gtk_grid_attach(GTK_GRID(grid),lab,0,i,1,1);
    gtk_grid_attach(GTK_GRID(grid),fields[i],1,i,1,1);
  }
  gtk_widget_show_all(dialog);
  while(gtk_dialog_run(GTK_DIALOG(dialog))==GTK_RESPONSE_ACCEPT){
    const gchar* name=gtk_entry_get_text(GTK_ENTRY(desc));
    const gchar* amount_text=gtk_entry_get_text(GTK_ENTRY(amount));
    const gchar* date_value=gtk_entry_get_text(GTK_ENTRY(date));
    gchar* end=nullptr;
    double value=g_ascii_strtod(amount_text,&end);
    if (!name[0] || !amount_text[0] || (end && *end) || value<=0 || !date_value[0]) {
      cashflow_set_style_status("Please enter a description, positive amount and date.");
      continue;
    }
    gchar* selected_type=gtk_combo_box_text_get_active_text(GTK_COMBO_BOX_TEXT(type));
    gchar* category=gtk_combo_box_text_get_active_text(GTK_COMBO_BOX_TEXT(cat));
    gchar* a=cashflow_encoded(name); gchar* b=cashflow_encoded(selected_type);
    gchar* c=cashflow_encoded(category); gchar* d=cashflow_encoded(date_value);
    gchar* js=g_strdup_printf("window.cashflowNativeAdd(decodeURIComponent('%s'),%.2f,decodeURIComponent('%s'),decodeURIComponent('%s'),decodeURIComponent('%s'))",
      a,value,b,c,d);
    cashflow_call_js(js);
    cashflow_set_style_status("Add transaction requested: check the summary cards below.");
    g_free(js);g_free(a);g_free(b);g_free(c);g_free(d);
    g_free(selected_type);g_free(category);
    break;
  }
  gtk_widget_destroy(dialog);
}
static void cashflow_native_filter(GtkWidget*, gpointer) {
  gchar* type=gtk_combo_box_text_get_active_text(GTK_COMBO_BOX_TEXT(cashflow_filter_combo));
  gchar* a=cashflow_encoded(type);g_free(type);
  gchar* b=cashflow_encoded(gtk_entry_get_text(GTK_ENTRY(cashflow_filter_entry)));
  gchar* js=g_strdup_printf("window.cashflowNativeFilter(decodeURIComponent('%s'),decodeURIComponent('%s'))",a,b);
  cashflow_call_js(js);g_free(js);g_free(a);g_free(b);
}
static void cashflow_native_reset(GtkWidget*, gpointer) {
  cashflow_call_js("window.cashflowNativeReset()");
  if(cashflow_filter_entry) gtk_entry_set_text(GTK_ENTRY(cashflow_filter_entry), "");
  if(cashflow_filter_combo) gtk_combo_box_set_active(GTK_COMBO_BOX(cashflow_filter_combo),0);
}
static void cashflow_native_debug(GtkWidget*, gpointer) {
  cashflow_call_js("document.getElementById('interactionStatus').textContent='JavaScript evaluated from native toolbar';true;");
  cashflow_set_style_status("JavaScript ping sent; check green message in dashboard.");
}

static void cashflow_setup_style_lab(FlView* view, GtkWindow* window) {
  // Work around WebKitGTK accelerated composition blank/black frames on Linux.
  g_setenv("WEBKIT_DISABLE_COMPOSITING_MODE", "1", FALSE);
  g_setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "1", FALSE);
// A separate native GTK toplevel avoids FlView's GPU/input surface capturing
// pointer events over the WebKit view or native toolbar.
cashflow_flutter_view = GTK_WIDGET(view);
cashflow_style_window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
gtk_window_set_title(GTK_WINDOW(cashflow_style_window),
                     "CashFlow - Tailwind CSS + Sass Dashboard");
gtk_window_set_default_size(GTK_WINDOW(cashflow_style_window), 1180, 780);
gtk_window_set_transient_for(GTK_WINDOW(cashflow_style_window), window);
gtk_window_set_destroy_with_parent(GTK_WINDOW(cashflow_style_window), TRUE);
g_signal_connect(cashflow_style_window, "delete-event",
                 G_CALLBACK(+[](GtkWidget* widget, GdkEvent*, gpointer) -> gboolean {
                   gtk_widget_hide(widget);
                   return TRUE;
                 }), nullptr);

  cashflow_style_panel = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
  gtk_widget_set_halign(cashflow_style_panel, GTK_ALIGN_FILL);
  gtk_widget_set_valign(cashflow_style_panel, GTK_ALIGN_FILL);
  gtk_widget_set_hexpand(cashflow_style_panel, TRUE);
  gtk_widget_set_vexpand(cashflow_style_panel, TRUE);

  GtkWidget* toolbar = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
  GtkWidget* title = gtk_label_new("Tailwind CSS + Sass | Real HTML/CSS");
  gtk_widget_set_hexpand(title, TRUE);
  gtk_widget_set_halign(title, GTK_ALIGN_START);
  gtk_widget_set_margin_start(title, 14);
  gtk_box_pack_start(GTK_BOX(toolbar), title, TRUE, TRUE, 0);
  GtkWidget* close_button = gtk_button_new_with_label("Close Style Lab");
  g_signal_connect(close_button, "clicked",
                   G_CALLBACK(cashflow_close_style_lab), nullptr);
  gtk_box_pack_end(GTK_BOX(toolbar), close_button, FALSE, FALSE, 0);
  gtk_widget_set_margin_end(close_button, 10);
  gtk_widget_set_margin_top(toolbar, 6);
  gtk_widget_set_margin_bottom(toolbar, 6);
  gtk_box_pack_start(GTK_BOX(cashflow_style_panel), toolbar, FALSE, FALSE, 0);

  GtkWidget* actions=gtk_box_new(GTK_ORIENTATION_HORIZONTAL,6);
  GtkWidget* add=gtk_button_new_with_label("+ Add transaction");
  GtkWidget* reset=gtk_button_new_with_label("Reset demo");
  GtkWidget* apply=gtk_button_new_with_label("Apply filter");
  GtkWidget* ping=gtk_button_new_with_label("Test JS");
  cashflow_filter_combo=gtk_combo_box_text_new();
  gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(cashflow_filter_combo),"all");
  gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(cashflow_filter_combo),"income");
  gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(cashflow_filter_combo),"expense");
  gtk_combo_box_set_active(GTK_COMBO_BOX(cashflow_filter_combo),0);
  cashflow_filter_entry=gtk_entry_new();
  gtk_entry_set_placeholder_text(GTK_ENTRY(cashflow_filter_entry),"Search transactions");
  gtk_box_pack_start(GTK_BOX(actions),add,FALSE,FALSE,0);
  gtk_box_pack_start(GTK_BOX(actions),reset,FALSE,FALSE,0);
  gtk_box_pack_start(GTK_BOX(actions),cashflow_filter_combo,FALSE,FALSE,0);
  gtk_box_pack_start(GTK_BOX(actions),cashflow_filter_entry,TRUE,TRUE,0);
  gtk_box_pack_start(GTK_BOX(actions),apply,FALSE,FALSE,0);
  gtk_box_pack_start(GTK_BOX(actions),ping,FALSE,FALSE,0);
  gtk_widget_set_margin_start(actions,12);
  gtk_widget_set_margin_end(actions,12);
  gtk_widget_set_margin_bottom(actions,5);
  gtk_box_pack_start(GTK_BOX(cashflow_style_panel),actions,FALSE,FALSE,0);
  g_signal_connect(add,"clicked",G_CALLBACK(cashflow_native_add),nullptr);
  g_signal_connect(reset,"clicked",G_CALLBACK(cashflow_native_reset),nullptr);
  g_signal_connect(apply,"clicked",G_CALLBACK(cashflow_native_filter),nullptr);
  g_signal_connect(ping,"clicked",G_CALLBACK(cashflow_native_debug),nullptr);


  cashflow_style_status = gtk_label_new("Waiting for HTML...");
  gtk_label_set_xalign(GTK_LABEL(cashflow_style_status), 0.0f);
  gtk_widget_set_margin_start(cashflow_style_status, 14);
  gtk_widget_set_margin_bottom(cashflow_style_status, 4);
  gtk_box_pack_start(GTK_BOX(cashflow_style_panel), cashflow_style_status,
                     FALSE, FALSE, 0);

  cashflow_style_webview = webkit_web_view_new();
  WebKitSettings* webkit_settings =
      webkit_web_view_get_settings(WEBKIT_WEB_VIEW(cashflow_style_webview));
  webkit_settings_set_enable_webgl(webkit_settings, FALSE);
  webkit_settings_set_enable_javascript(webkit_settings, TRUE);
  GdkRGBA white = {1.0, 1.0, 1.0, 1.0};
  webkit_web_view_set_background_color(WEBKIT_WEB_VIEW(cashflow_style_webview), &white);
  gtk_widget_set_hexpand(cashflow_style_webview, TRUE);
  gtk_widget_set_vexpand(cashflow_style_webview, TRUE);
  gtk_box_pack_start(GTK_BOX(cashflow_style_panel), cashflow_style_webview,
                     TRUE, TRUE, 0);
  g_signal_connect(cashflow_style_webview, "load-failed",
                   G_CALLBACK(cashflow_style_failed), nullptr);
  g_signal_connect(cashflow_style_webview, "load-changed",
                   G_CALLBACK(cashflow_style_load_changed), nullptr);

  gtk_container_add(GTK_CONTAINER(cashflow_style_window), cashflow_style_panel);
  // The window remains hidden until the Flutter method channel requests show.
  gtk_widget_hide(cashflow_style_window);

  FlBinaryMessenger* messenger =
      fl_engine_get_binary_messenger(fl_view_get_engine(view));
  g_autoptr(FlStandardMethodCodec) codec = fl_standard_method_codec_new();
  FlMethodChannel* channel = fl_method_channel_new(
      messenger, "cashflow/style_lab", FL_METHOD_CODEC(codec));
  fl_method_channel_set_method_call_handler(
      channel, cashflow_style_method_handler, nullptr, nullptr);
  // Channel lifetime is managed by its registered handler and Flutter engine.
}
