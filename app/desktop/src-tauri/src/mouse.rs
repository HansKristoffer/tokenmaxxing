//! Lets the game catch the mouse on a Mac (pointer lock), as it does in a browser. WebKit asks the web view's delegate
//! first, by a method of its own that wry has not got, and takes no answer for a no: the cursor then stays on the
//! screen in the shooter. This adds the method. On Windows and Linux the web view needs no asking.

use block2::DynBlock;
use objc2::ffi::class_addMethod;
use objc2::runtime::{AnyObject, Bool, Imp, Sel};
use objc2::{msg_send, sel};
use std::ffi::c_void;

/// WebKit's own `WKUIDelegatePrivate`: whether the page may have the mouse. It may: a page only gets to ask from a
/// click or a key, WebKit lets go of the mouse at Escape and when the window is left, and the window only ever shows
/// the game (`on_navigation`).
unsafe extern "C-unwind" fn allow(
    _delegate: *mut AnyObject,
    _cmd: Sel,
    _webview: *mut AnyObject,
    answer: &DynBlock<dyn Fn(Bool)>,
) {
    answer.call((Bool::YES,));
}

/// `webview` is a `WKWebView` with its delegate in place. Call it on the main thread.
///
/// # Safety
/// `webview` must point to a live `WKWebView`.
pub unsafe fn may_be_caught(webview: *mut c_void) {
    let webview = webview.cast::<AnyObject>();
    let delegate: *mut AnyObject = msg_send![webview, UIDelegate];
    let Some(class) = delegate.as_ref().map(AnyObject::class) else {
        return;
    };
    type Allow =
        unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, &DynBlock<dyn Fn(Bool)>);
    // Added once for the life of the app; for the next window it is there already, and this does nothing.
    class_addMethod(
        std::ptr::from_ref(class).cast_mut(),
        sel!(_webViewDidRequestPointerLock:completionHandler:),
        std::mem::transmute::<Allow, Imp>(allow),
        c"v@:@@?".as_ptr(),
    );
    // WebKit looks at what a delegate can do when it is set, not when it asks.
    let _: () = msg_send![webview, setUIDelegate: delegate];
}
